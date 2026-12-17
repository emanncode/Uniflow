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
