import { describe, it, expect } from "vitest";
import {
  isAssignableStaffStatus,
  isProtectedProfileRole,
  isProvisionableStaffRole,
  parseStudentLevel,
  PROTECTED_PROFILE_ROLES,
  STAFF_PROVISIONABLE_ROLES,
} from "@/lib/staff-roles";

describe("staff role policy", () => {
  it("allows only the portal's provisionable roles", () => {
    for (const role of ["student", "lecturer", "dean", "hod"]) {
      expect(isProvisionableStaffRole(role)).toBe(true);
    }
    expect([...STAFF_PROVISIONABLE_ROLES]).not.toContain("uniflow_admin");
    expect([...STAFF_PROVISIONABLE_ROLES]).not.toContain("university_admin");
  });

  it("never treats privileged roles as provisionable", () => {
    for (const role of PROTECTED_PROFILE_ROLES) {
      expect(isProtectedProfileRole(role)).toBe(true);
      expect(isProvisionableStaffRole(role)).toBe(false);
    }
  });

  it("rejects empty, unknown and casing-variant values", () => {
    expect(isProvisionableStaffRole(null)).toBe(false);
    expect(isProvisionableStaffRole(undefined)).toBe(false);
    expect(isProvisionableStaffRole("")).toBe(false);
    expect(isProvisionableStaffRole("root")).toBe(false);
    expect(isProvisionableStaffRole("Uniflow_Admin")).toBe(false);
  });

  it("validates staff statuses", () => {
    expect(isAssignableStaffStatus("active")).toBe(true);
    expect(isAssignableStaffStatus("pending")).toBe(true);
    expect(isAssignableStaffStatus("inactive")).toBe(true);
    expect(isAssignableStaffStatus("deleted")).toBe(false);
    expect(isAssignableStaffStatus("")).toBe(false);
  });

  it("parses student levels from numbers and strings", () => {
    expect(parseStudentLevel(100)).toBe(100);
    expect(parseStudentLevel("500")).toBe(500);
    expect(parseStudentLevel("300")).toBe(300);
    expect(parseStudentLevel("600")).toBeNull();
    expect(parseStudentLevel("abc")).toBeNull();
    expect(parseStudentLevel("")).toBeNull();
    expect(parseStudentLevel(null)).toBeNull();
    expect(parseStudentLevel(undefined)).toBeNull();
  });
});
