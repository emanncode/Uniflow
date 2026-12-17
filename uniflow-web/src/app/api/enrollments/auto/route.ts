import { createAdminClient } from "@/lib/supabase-admin";
import { getAcademicContext } from "@/lib/academic";
import { autoEnrollDepartment } from "@/lib/enrollments-server";
import { requireUniversityAdmin } from "@/lib/api-auth";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      university_id,
      department_id,
      academic_session: sessionOverride,
      semester: semesterOverride,
    } = body as {
      university_id?: string;
      department_id?: string;
      academic_session?: string;
      semester?: 1 | 2;
    };

    if (!university_id || !department_id) {
      return NextResponse.json(
        { error: "university_id and department_id are required" },
        { status: 400 },
      );
    }

    const authError = await requireUniversityAdmin(university_id);
    if (authError) return authError;

    const ctx = getAcademicContext();
    const supabase = createAdminClient();

    // Tenant check: the department must belong to the university the caller manages.
    const { data: department, error: departmentError } = await supabase
      .from("departments")
      .select("id")
      .eq("id", department_id)
      .eq("university_id", university_id)
      .maybeSingle();

    if (departmentError) {
      return NextResponse.json({ error: departmentError.message }, { status: 500 });
    }
    if (!department) {
      return NextResponse.json(
        { error: "Department not found for this university" },
        { status: 400 },
      );
    }

    const result = await autoEnrollDepartment(supabase, {
      university_id,
      department_id,
      academic_session: sessionOverride ?? ctx.academic_session,
      semester: semesterOverride ?? ctx.semester,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Auto-enroll failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}