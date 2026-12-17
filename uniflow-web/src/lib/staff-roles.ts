/**
 * Role policy for account provisioning through the admin APIs.
 *
 * A university admin may create or edit accounts only inside their own
 * university, and only for the roles the admin portal actually offers.
 * Platform (`uniflow_admin`) and university-admin roles are provisioned
 * through privileged flows, never through `/api/create-staff` or
 * `/api/staff`, so they are rejected here even when a caller sends them
 * directly to the API.
 */

export const STAFF_PROVISIONABLE_ROLES = [
  "student",
  "lecturer",
  "dean",
  "hod",
] as const;

export type StaffProvisionableRole = (typeof STAFF_PROVISIONABLE_ROLES)[number];

/** Roles that this API must never write to `profiles.role`. */
export const PROTECTED_PROFILE_ROLES = [
  "uniflow_admin",
  "university_admin",
] as const;

export const STAFF_STATUSES = ["active", "pending", "inactive"] as const;

export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const VALID_STUDENT_LEVELS = [100, 200, 300, 400, 500] as const;

/** Staff roles that may be assigned to teach a course. */
export const TEACHING_STAFF_ROLES = ["lecturer", "dean", "hod"] as const;

export function isProvisionableStaffRole(
  value: string | null | undefined,
): value is StaffProvisionableRole {
  return (
    !!value && (STAFF_PROVISIONABLE_ROLES as readonly string[]).includes(value)
  );
}

export function isProtectedProfileRole(
  value: string | null | undefined,
): boolean {
  return (
    !!value && (PROTECTED_PROFILE_ROLES as readonly string[]).includes(value)
  );
}

export function isAssignableStaffStatus(
  value: string | null | undefined,
): value is StaffStatus {
  return !!value && (STAFF_STATUSES as readonly string[]).includes(value);
}

/**
 * Parses a student level from either a number or a numeric string.
 * Returns null when the value is empty or not one of the supported levels.
 */
export function parseStudentLevel(
  value: number | string | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : parseInt(String(value), 10);
  return (VALID_STUDENT_LEVELS as readonly number[]).includes(parsed)
    ? parsed
    : null;
}
