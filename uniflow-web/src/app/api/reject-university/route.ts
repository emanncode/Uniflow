import { createAdminClient } from '@/lib/supabase-admin'
import { sendEmail, universityRejectedEmail } from '@/lib/email'
import { requireSuperAdmin } from '@/lib/api-auth'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const rejectUniversitySchema = z.object({
  registrationId: z.string().uuid(),
  reason: z.string().trim().min(3, 'A rejection reason is required').max(1000),
})

export async function POST(req: Request) {
  // `/api/*` bypasses the page-route auth in proxy.ts, so this route must
  // enforce its own authority before touching the service-role client.
  const authError = await requireSuperAdmin()
  if (authError) return authError

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = rejectUniversitySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input data', details: parsed.error.issues },
      { status: 400 },
    )
  }

  const { registrationId, reason } = parsed.data

  try {
    const supabase = createAdminClient()

    const { data: reg, error: fetchError } = await supabase
      .from('university_registrations')
      .select('university_name, official_email, status')
      .eq('id', registrationId)
      .single()

    if (fetchError || !reg) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 })
    }

    if (reg.status !== 'pending') {
      return NextResponse.json(
        { error: `Registration is already ${reg.status}` },
        { status: 409 },
      )
    }

    // Guard the transition in the query itself so two concurrent reviewers
    // cannot both "win", and confirm a row actually changed before emailing.
    const { data: updated, error: updateError } = await supabase
      .from('university_registrations')
      .update({ status: 'rejected', rejection_reason: reason })
      .eq('id', registrationId)
      .eq('status', 'pending')
      .select('id')

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    if (!updated || updated.length === 0) {
      return NextResponse.json(
        { error: 'Registration changed before it could be rejected. Reload and try again.' },
        { status: 409 },
      )
    }

    // The database change is committed; an email failure must not be reported
    // as a failed rejection.
    let emailSent = false
    try {
      await sendEmail(
        reg.official_email,
        'Update on your Uniflow registration',
        universityRejectedEmail(reg.university_name, reason),
      )
      emailSent = true
    } catch (emailError) {
      console.error('Reject University: failed to send rejection email:', emailError)
    }

    return NextResponse.json({ success: true, emailSent, registrationId })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'An unknown error occurred'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
