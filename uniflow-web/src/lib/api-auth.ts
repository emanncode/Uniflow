import { NextResponse } from "next/server";
import { canManageUniversityWithSession, getSession } from "./auth";

function authError(error: string, status: 400 | 401 | 403) {
  return NextResponse.json({ error }, { status });
}

/**
 * Shared auth helper for API routes.
 *
 * Returns a NextResponse error if the caller is missing, unauthenticated or
 * not allowed to manage the given university; otherwise null (proceed).
 *
 * Distinguishing 401 from 403 matters: an anonymous request must never look
 * like an authorization decision made about a real user.
 */
export async function requireUniversityAdmin(
  universityId: string | null | undefined,
): Promise<NextResponse | null> {
  if (!universityId) {
    return authError("university_id is required", 400);
  }

  const session = await getSession();
  if (!session) {
    return authError("Authentication required", 401);
  }

  if (!(await canManageUniversityWithSession(session, universityId))) {
    return authError("Unauthorized", 403);
  }

  return null;
}

export async function requireSuperAdmin(): Promise<NextResponse | null> {
  const session = await getSession();
  if (!session) {
    return authError("Authentication required", 401);
  }

  if (session.profile?.role !== "uniflow_admin") {
    return authError(
      "Unauthorized: Only Uniflow Admins can perform this action.",
      403,
    );
  }

  return null;
}

export { requireUniversityAdmin as withUniversityAdmin };
