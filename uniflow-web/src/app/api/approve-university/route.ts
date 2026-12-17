import { createAdminClient } from '@/lib/supabase-admin'
import { generateTempPassword } from '@/lib/utils'
import { NextResponse } from 'next/server'
import {
  normalizeOrThrow,
  sendEmail,
  universityApprovedEmail,
} from '@/lib/email'
import { requireSuperAdmin } from '@/lib/api-auth'
import { universityAdminPasswordResetUrl } from '@/lib/password-reset'
import { z } from 'zod'

const approveUniversitySchema = z.object({
  registrationId: z.string().uuid(),
})

export async function POST(request: Request) {
  try {
    const authFailure = await requireSuperAdmin()
    if (authFailure) return authFailure

    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    const parsedBody = approveUniversitySchema.safeParse(rawBody)
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: 'Invalid input data', details: parsedBody.error.issues },
        { status: 400 },
      )
    }

    const { registrationId } = parsedBody.data
    const supabase = createAdminClient()

    const { data: reg, error: regError } = await supabase
      .from('university_registrations')
      .select('*')
      .eq('id', registrationId)
      .single()

    if (regError || !reg) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 })
    }

    if (reg.status !== 'pending') {
      return NextResponse.json(
        { error: `Registration is already ${reg.status}` },
        { status: 409 },
      )
    }

    let finalEmail: string
    try {
      finalEmail = normalizeOrThrow(reg.official_email)
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Invalid email address in registration'
      return NextResponse.json({ error: message }, { status: 400 })
    }

    if (finalEmail.toLowerCase() !== (reg.official_email || '').trim().toLowerCase()) {
      console.log(`Approve University: Corrected email domain ${reg.official_email} -> ${finalEmail}`)
    }

    const bootstrapPassword = generateTempPassword()
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: finalEmail,
      password: bootstrapPassword,
      email_confirm: true,
    })

    if (authError || !authData?.user) {
      const message =
        (authError as { message?: string } | null)?.message ??
        'Failed to create university admin account'
      return NextResponse.json({ error: message }, { status: 500 })
    }

    const adminUserId = authData.user.id

    const { data: uniData, error: uniError } = await supabase
      .from('universities')
      .insert({
        name: reg.university_name,
        short_name: reg.short_name,
        country: reg.country,
        state: reg.state,
        is_active: true,
        status: 'approved',
      })
      .select()
      .single()

    if (uniError) {
      await supabase.auth.admin.deleteUser(adminUserId)
      return NextResponse.json({ error: uniError.message }, { status: 500 })
    }

    const { error: profileError } = await supabase.from('profiles').insert({
      id: adminUserId,
      university_id: uniData.id,
      full_name: reg.contact_person_name,
      email: finalEmail,
      role: 'university_admin',
    })

    if (profileError) {
      await supabase.auth.admin.deleteUser(adminUserId)
      return NextResponse.json({ error: profileError.message }, { status: 500 })
    }

    const { error: adminError } = await supabase.from('university_admins').insert({
      user_id: adminUserId,
      university_id: uniData.id,
    })

    if (adminError) {
      await supabase.from('profiles').delete().eq('id', adminUserId)
      await supabase.auth.admin.deleteUser(adminUserId)
      return NextResponse.json({ error: adminError.message }, { status: 500 })
    }

    const { data: markedApproved, error: markError } = await supabase
      .from('university_registrations')
      .update({ status: 'approved' })
      .eq('id', registrationId)
      .eq('status', 'pending')
      .select('id')

    if (markError) {
      return NextResponse.json({ error: markError.message }, { status: 500 })
    }

    if (!markedApproved || markedApproved.length === 0) {
      return NextResponse.json(
        {
          error:
            'Registration changed while it was being approved. Review the university record before retrying.',
        },
        { status: 409 },
      )
    }

    const resetRedirect = universityAdminPasswordResetUrl(reg.short_name)
    const { data: linkData } = await supabase.auth.admin.generateLink({
      type: 'recovery',
      email: finalEmail,
      options: { redirectTo: resetRedirect },
    })

    let emailSent = false
    try {
      await sendEmail(
        finalEmail,
        'Your university is approved on Uniflow 🎉',
        universityApprovedEmail(
          reg.university_name,
          reg.short_name,
          finalEmail,
          linkData?.properties?.action_link ?? resetRedirect,
        ),
      )
      emailSent = true
    } catch (emailError) {
      console.error('Approve University: failed to send approval email:', emailError)
    }

    return NextResponse.json({
      success: true,
      emailSent,
      email: finalEmail,
      universityName: reg.university_name,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'An unknown error occurred'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}