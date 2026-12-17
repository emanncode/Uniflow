import { createAdminClient } from '@/lib/supabase-admin'
import { defaultPasswordResetUrl } from '@/lib/password-reset'
import { generateTempPassword } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { normalizeOrThrow } from '@/lib/email'
import { requireUniversityAdmin } from '@/lib/api-auth'
import {
  isProtectedProfileRole,
  isProvisionableStaffRole,
  parseStudentLevel,
  STAFF_PROVISIONABLE_ROLES,
} from '@/lib/staff-roles'
import { z } from 'zod'

const createStaffSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(200),
  email: z.string().min(3).max(320),
  role: z.string().optional(),
  department_id: z.string().uuid().nullish(),
  university_id: z.string().uuid(),
  level: z.union([z.number(), z.string(), z.null()]).optional(),
})

export async function POST(req: Request) {
  let rawBody: unknown
  try {
    rawBody = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsedBody = createStaffSchema.safeParse(rawBody)
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: 'Invalid input data', details: parsedBody.error.issues },
      { status: 400 },
    )
  }

  const {
    full_name,
    email,
    role,
    department_id,
    university_id,
    level,
  } = parsedBody.data

  // Authority is checked against the university the caller claims, and again
  // implicitly by every scoped query below.
  const isAuthorized = await requireUniversityAdmin(university_id)
  if (isAuthorized) return isAuthorized

  // Explicit allowlist: a university admin may provision teaching and student
  // accounts only. Platform and university-admin roles must never be writable
  // through this route, even when sent directly.
  const normalizedRole = (role ?? 'lecturer').trim().toLowerCase()
  if (isProtectedProfileRole(normalizedRole)) {
    return NextResponse.json(
      { error: `Role "${normalizedRole}" cannot be provisioned through this endpoint.` },
      { status: 403 },
    )
  }
  if (!isProvisionableStaffRole(normalizedRole)) {
    return NextResponse.json(
      {
        error: `Unsupported role. Allowed roles: ${STAFF_PROVISIONABLE_ROLES.join(', ')}.`,
      },
      { status: 400 },
    )
  }

  let finalEmail: string
  try {
    finalEmail = normalizeOrThrow(email)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Invalid email address'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  if (finalEmail.toLowerCase() !== (email || '').trim().toLowerCase()) {
    console.log(`API Create Staff: Corrected email domain ${email} -> ${finalEmail}`)
  }

  const parsedLevel = parseStudentLevel(level)
  if (normalizedRole === 'student') {
    if (parsedLevel === null) {
      return NextResponse.json(
        { error: 'Student level is required (100, 200, 300, 400, or 500)' },
        { status: 400 },
      )
    }
  } else if (level !== undefined && level !== null && level !== '' && parsedLevel === null) {
    return NextResponse.json({ error: 'Invalid level value' }, { status: 400 })
  }

  try {
    const supabase = createAdminClient()

    // Tenant check: a department can only be used by its own university.
    if (department_id) {
      const { data: department, error: departmentError } = await supabase
        .from('departments')
        .select('id')
        .eq('id', department_id)
        .eq('university_id', university_id)
        .maybeSingle()

      if (departmentError) {
        return NextResponse.json({ error: departmentError.message }, { status: 500 })
      }
      if (!department) {
        return NextResponse.json(
          { error: 'Department not found for this university' },
          { status: 400 },
        )
      }
    }

    console.log(
      `API Create Staff: Creating ${normalizedRole} ${finalEmail} for university ${university_id}`,
    )

    const bootstrapPassword = generateTempPassword()
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: finalEmail,
      password: bootstrapPassword,
      email_confirm: true,
    })

    if (authError) {
      console.error('API Create Staff: Auth error:', authError.message)
      return NextResponse.json({ error: authError.message }, { status: 500 })
    }

    const { error: profileError } = await supabase.from('profiles').insert({
      id: authData.user.id,
      full_name,
      email: finalEmail,
      role: normalizedRole,
      university_id,
      department_id: department_id || null,
      level: normalizedRole === 'student' ? parsedLevel : null,
      status: 'active',
    })

    if (profileError) {
      console.error('API Create Staff: Profile error:', profileError.message)
      await supabase.auth.admin.deleteUser(authData.user.id)
      return NextResponse.json({ error: profileError.message }, { status: 500 })
    }

    // Account exists now; a failed setup email is reported, not thrown.
    let emailSent = false
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(finalEmail, {
        redirectTo: defaultPasswordResetUrl(),
      })
      if (resetError) throw resetError
      emailSent = true
    } catch (e: unknown) {
      console.warn('API Create Staff: Failed to send reset email:', e)
    }

    return NextResponse.json({
      success: true,
      emailSent,
      email: finalEmail,
      name: full_name,
      role: normalizedRole,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'An unknown error occurred'
    console.error('API Create Staff: Internal error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
