import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { jsonRequest, filterValue } from "./helpers/supabase-mock";

vi.mock("@/lib/supabase-admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({
  requireUniversityAdmin: vi.fn(),
  requireSuperAdmin: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => null),
  getClientIp: vi.fn(async () => "203.0.113.10"),
}));
vi.mock("@/lib/academic", () => ({
  getCurrentAcademicSession: vi.fn(() => "2026/2027"),
  getAcademicContext: vi.fn(() => ({
    academic_session: "2026/2027",
    semester: 1,
  })),
}));
vi.mock("@/lib/course-offerings-server", () => ({
  upsertCourseOffering: vi.fn(async () => undefined),
  syncLegacyLecturerCourse: vi.fn(async () => undefined),
}));

import { createAdminClient } from "@/lib/supabase-admin";
import { requireUniversityAdmin } from "@/lib/api-auth";
import {
  upsertCourseOffering,
  syncLegacyLecturerCourse,
} from "@/lib/course-offerings-server";
import { createSupabaseMock, type MockHandler } from "./helpers/supabase-mock";
import { GET, POST } from "@/app/api/lecturer-courses/route";

const UNIVERSITY_ID = "22222222-2222-4222-8222-222222222222";
const COURSE_ID = "55555555-5555-4555-8555-555555555555";
const LECTURER_ID = "66666666-6666-4666-8666-666666666666";

const mockRequireUniversityAdmin = vi.mocked(requireUniversityAdmin);
const mockCreateAdminClient = vi.mocked(createAdminClient);
const mockUpsertOffering = vi.mocked(upsertCourseOffering);
const mockSyncLegacy = vi.mocked(syncLegacyLecturerCourse);

function registerHandler(onCall: MockHandler) {
  const mock = createSupabaseMock({ onCall });
  mockCreateAdminClient.mockReturnValue(mock.client as never);
  return mock;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireUniversityAdmin.mockResolvedValue(null);
});

describe("POST /api/lecturer-courses tenant scope", () => {
  it("rejects anonymous requests with 401 and writes nothing", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = registerHandler(() => ({}));

    const res = await POST(
      jsonRequest("http://localhost/api/lecturer-courses", {
        university_id: UNIVERSITY_ID,
        course_id: COURSE_ID,
        semester: 1,
        lecturer_id: LECTURER_ID,
      }),
    );

    expect(res.status).toBe(401);
    expect(mock.calls).toEqual([]);
    expect(mockUpsertOffering).not.toHaveBeenCalled();
  });

  it("rejects a course that belongs to another university", async () => {
    const mock = registerHandler((call) => {
      if (call.table === "courses" && call.action === "select") {
        return { data: null, error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/lecturer-courses", {
        university_id: UNIVERSITY_ID,
        course_id: COURSE_ID,
        semester: 1,
        lecturer_id: LECTURER_ID,
      }),
    );

    expect(res.status).toBe(400);
    const courseLookup = mock.calls.find((call) => call.table === "courses");
    expect(filterValue(courseLookup!, "university_id")).toBe(UNIVERSITY_ID);
    expect(mockUpsertOffering).not.toHaveBeenCalled();
    expect(mockSyncLegacy).not.toHaveBeenCalled();
  });

  it("rejects a lecturer from another university", async () => {
    const mock = registerHandler((call) => {
      if (call.table === "courses") {
        return { data: { id: COURSE_ID }, error: null };
      }
      if (call.table === "profiles") {
        // Profile query is tenant-scoped, so a foreign lecturer returns nothing.
        return { data: [], error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/lecturer-courses", {
        university_id: UNIVERSITY_ID,
        course_id: COURSE_ID,
        semester: 1,
        lecturer_id: LECTURER_ID,
      }),
    );

    expect(res.status).toBe(400);
    const profileLookup = mock.calls.find((call) => call.table === "profiles");
    expect(filterValue(profileLookup!, "university_id")).toBe(UNIVERSITY_ID);
    expect(filterValue(profileLookup!, "id")).toEqual([LECTURER_ID]);
    expect(mockUpsertOffering).not.toHaveBeenCalled();
  });

  it("rejects a non-teaching profile assigned as lecturer", async () => {
    registerHandler((call) => {
      if (call.table === "courses") {
        return { data: { id: COURSE_ID }, error: null };
      }
      if (call.table === "profiles") {
        return { data: [{ id: LECTURER_ID, role: "student" }], error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/lecturer-courses", {
        university_id: UNIVERSITY_ID,
        course_id: COURSE_ID,
        semester: 1,
        lecturer_id: LECTURER_ID,
      }),
    );

    expect(res.status).toBe(400);
    expect(mockUpsertOffering).not.toHaveBeenCalled();
  });

  it("assigns a valid lecturer in the caller's university", async () => {
    registerHandler((call) => {
      if (call.table === "courses" && call.action === "select") {
        return { data: { id: COURSE_ID, department_id: "dept-1" }, error: null };
      }
      if (call.table === "profiles") {
        return { data: [{ id: LECTURER_ID, role: "lecturer" }], error: null };
      }
      if (call.table === "lecturer_courses" && call.action === "select") {
        return { data: { id: "assignment-1" }, error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/lecturer-courses", {
        university_id: UNIVERSITY_ID,
        course_id: COURSE_ID,
        semester: 1,
        lecturer_id: LECTURER_ID,
      }),
    );

    expect(res.status).toBe(200);
    expect(mockUpsertOffering).toHaveBeenCalledTimes(1);
    expect(mockSyncLegacy).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/lecturer-courses tenant scope", () => {
  it("never queries assignments for another university's course ids", async () => {
    const foreignCourseId = "99999999-9999-4999-8999-999999999999";
    const mock = registerHandler((call) => {
      if (call.table === "courses") {
        return { data: [{ id: COURSE_ID }], error: null };
      }
      if (call.table === "lecturer_courses") {
        return { data: [], error: null };
      }
      return {};
    });

    const res = await GET(
      new Request(
        `http://localhost/api/lecturer-courses?university_id=${UNIVERSITY_ID}&course_ids=${COURSE_ID},${foreignCourseId}`,
      ),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: {} });

    const assignments = mock.calls.find((call) => call.table === "lecturer_courses");
    expect(filterValue(assignments!, "course_id")).toEqual([COURSE_ID]);
  });
});
