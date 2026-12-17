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

import { createAdminClient } from "@/lib/supabase-admin";
import { requireUniversityAdmin } from "@/lib/api-auth";
import { createSupabaseMock, type MockHandler } from "./helpers/supabase-mock";
import { PATCH, DELETE } from "@/app/api/staff/route";

const PROFILE_ID = "44444444-4444-4444-8444-444444444444";
const UNIVERSITY_ID = "22222222-2222-4222-8222-222222222222";
const DEPARTMENT_ID = "33333333-3333-4333-8333-333333333333";

const mockRequireUniversityAdmin = vi.mocked(requireUniversityAdmin);
const mockCreateAdminClient = vi.mocked(createAdminClient);

function registerHandler(currentProfile: unknown, onCall?: MockHandler) {
  const mock = createSupabaseMock({
    onCall: (call) => {
      if (
        call.table === "profiles" &&
        call.action === "select"
      ) {
        return { data: currentProfile, error: null };
      }
      return onCall ? onCall(call) : {};
    },
  });
  mockCreateAdminClient.mockReturnValue(mock.client as never);
  return mock;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireUniversityAdmin.mockResolvedValue(null);
});

describe("PATCH /api/staff", () => {
  it("rejects anonymous requests with 401 and no writes", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = registerHandler({
      email: "ada@aaua.edu.ng",
      university_id: UNIVERSITY_ID,
      role: "lecturer",
    });

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, full_name: "New Name" },
        "PATCH",
      ),
    );

    expect(res.status).toBe(401);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("refuses to promote an existing profile to a privileged role", async () => {
    const mock = registerHandler({
      email: "ada@aaua.edu.ng",
      university_id: UNIVERSITY_ID,
      role: "lecturer",
    });

    for (const role of ["uniflow_admin", "university_admin"]) {
      const res = await PATCH(
        jsonRequest(
          "http://localhost/api/staff",
          { id: PROFILE_ID, role },
          "PATCH",
        ),
      );
      expect(res.status).toBe(403);
    }

    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("rejects unsupported role and status values", async () => {
    const mock = registerHandler({
      email: "ada@aaua.edu.ng",
      university_id: UNIVERSITY_ID,
      role: "lecturer",
    });

    const badRole = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, role: "root" },
        "PATCH",
      ),
    );
    expect(badRole.status).toBe(400);

    const badStatus = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, status: "deleted" },
        "PATCH",
      ),
    );
    expect(badStatus.status).toBe(400);

    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("does not allow editing a uniflow_admin profile", async () => {
    const mock = registerHandler({
      email: "boss@uniflow.app",
      university_id: UNIVERSITY_ID,
      role: "uniflow_admin",
    });

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, full_name: "Hijacked" },
        "PATCH",
      ),
    );

    expect(res.status).toBe(403);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("allows a valid scoped profile update", async () => {
    const mock = registerHandler(
      {
        email: "ada@aaua.edu.ng",
        university_id: UNIVERSITY_ID,
        role: "lecturer",
      },
      (call) => {
        if (call.table === "profiles" && call.action === "update") {
          return { error: null };
        }
        return {};
      },
    );

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, role: "hod", status: "active" },
        "PATCH",
      ),
    );

    expect(res.status).toBe(200);
    const update = mock.calls.find((call) => call.action === "update");
    expect(update?.payload).toEqual({ status: "active", role: "hod" });
    expect(filterValue(update!, "id")).toBe(PROFILE_ID);
  });

  it("accepts a department that belongs to the profile's university", async () => {
    const mock = registerHandler(
      {
        email: "ada@aaua.edu.ng",
        university_id: UNIVERSITY_ID,
        role: "lecturer",
      },
      (call) => {
        if (call.table === "departments") {
          return { data: { id: DEPARTMENT_ID }, error: null };
        }
        if (call.table === "profiles" && call.action === "update") {
          return { error: null };
        }
        return {};
      },
    );

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: DEPARTMENT_ID },
        "PATCH",
      ),
    );

    expect(res.status).toBe(200);
    const departmentQuery = mock.calls.find((call) => call.table === "departments");
    expect(filterValue(departmentQuery!, "id")).toBe(DEPARTMENT_ID);
    expect(filterValue(departmentQuery!, "university_id")).toBe(UNIVERSITY_ID);
    const update = mock.calls.find((call) => call.action === "update");
    expect(update?.payload).toEqual({ department_id: DEPARTMENT_ID });
  });

  it("rejects a department belonging to another university without updating", async () => {
    const mock = registerHandler(
      {
        email: "ada@aaua.edu.ng",
        university_id: UNIVERSITY_ID,
        role: "lecturer",
      },
      (call) => {
        if (call.table === "departments") {
          // The row exists under another university, so the tenant-scoped
          // lookup filters it out and returns nothing.
          return { data: null, error: null };
        }
        return {};
      },
    );

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: DEPARTMENT_ID },
        "PATCH",
      ),
    );

    expect(res.status).toBe(400);
    const departmentQuery = mock.calls.find((call) => call.table === "departments");
    expect(filterValue(departmentQuery!, "university_id")).toBe(UNIVERSITY_ID);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("rejects a nonexistent department without updating", async () => {
    const mock = registerHandler(
      {
        email: "ada@aaua.edu.ng",
        university_id: UNIVERSITY_ID,
        role: "lecturer",
      },
      (call) => {
        if (call.table === "departments") {
          return { data: null, error: null };
        }
        return {};
      },
    );

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: DEPARTMENT_ID },
        "PATCH",
      ),
    );

    expect(res.status).toBe(400);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });

  it("rejects an invalid department id before touching the database", async () => {
    const mock = registerHandler({
      email: "ada@aaua.edu.ng",
      university_id: UNIVERSITY_ID,
      role: "lecturer",
    });

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: "dept-not-a-uuid" },
        "PATCH",
      ),
    );

    expect(res.status).toBe(400);
    expect(mock.calls).toEqual([]);
  });

  it("clears the department when department_id is null", async () => {
    const mock = registerHandler(
      {
        email: "ada@aaua.edu.ng",
        university_id: UNIVERSITY_ID,
        role: "lecturer",
      },
      (call) => {
        if (call.table === "profiles" && call.action === "update") {
          return { error: null };
        }
        return {};
      },
    );

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: null },
        "PATCH",
      ),
    );

    expect(res.status).toBe(200);
    expect(mock.calls.some((call) => call.table === "departments")).toBe(false);
    const update = mock.calls.find((call) => call.action === "update");
    expect(update?.payload).toEqual({ department_id: null });
  });

  it("rejects an authenticated caller without authority over the profile's university", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Unauthorized" }, { status: 403 }),
    );
    const mock = registerHandler({
      email: "ada@aaua.edu.ng",
      university_id: UNIVERSITY_ID,
      role: "lecturer",
    });

    const res = await PATCH(
      jsonRequest(
        "http://localhost/api/staff",
        { id: PROFILE_ID, department_id: DEPARTMENT_ID },
        "PATCH",
      ),
    );

    expect(res.status).toBe(403);
    expect(mock.calls.some((call) => call.table === "departments")).toBe(false);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
  });
});

describe("DELETE /api/staff", () => {
  it("rejects anonymous requests with 401 and deletes nothing", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = registerHandler({
      university_id: UNIVERSITY_ID,
      role: "student",
    });

    const res = await DELETE(
      jsonRequest("http://localhost/api/staff", { id: PROFILE_ID }, "DELETE"),
    );

    expect(res.status).toBe(401);
    expect(mock.admin.deleteUser).not.toHaveBeenCalled();
    expect(mock.calls.some((call) => call.action === "delete")).toBe(false);
  });

  it("refuses to delete a privileged profile", async () => {
    const mock = registerHandler({
      university_id: UNIVERSITY_ID,
      role: "university_admin",
    });

    const res = await DELETE(
      jsonRequest("http://localhost/api/staff", { id: PROFILE_ID }, "DELETE"),
    );

    expect(res.status).toBe(403);
    expect(mock.admin.deleteUser).not.toHaveBeenCalled();
    expect(mock.calls.some((call) => call.action === "delete")).toBe(false);
  });

  it("deletes a scoped staff profile", async () => {
    const mock = registerHandler({
      university_id: UNIVERSITY_ID,
      role: "student",
    });

    const res = await DELETE(
      jsonRequest("http://localhost/api/staff", { id: PROFILE_ID }, "DELETE"),
    );

    expect(res.status).toBe(200);
    expect(mock.admin.deleteUser).toHaveBeenCalledWith(PROFILE_ID);
    const deletion = mock.calls.find((call) => call.action === "delete");
    expect(filterValue(deletion!, "id")).toBe(PROFILE_ID);
  });
});
