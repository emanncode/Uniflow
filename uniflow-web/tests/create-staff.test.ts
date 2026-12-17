import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { jsonRequest, filterValue } from "./helpers/supabase-mock";

vi.mock("@/lib/supabase-admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({
  requireUniversityAdmin: vi.fn(),
  requireSuperAdmin: vi.fn(),
}));

import { createAdminClient } from "@/lib/supabase-admin";
import { requireUniversityAdmin } from "@/lib/api-auth";
import {
  createSupabaseMock,
  type AuthOverrides,
  type MockHandler,
} from "./helpers/supabase-mock";
import { POST } from "@/app/api/create-staff/route";

const UNIVERSITY_ID = "22222222-2222-4222-8222-222222222222";
const DEPARTMENT_ID = "33333333-3333-4333-8333-333333333333";

const mockRequireUniversityAdmin = vi.mocked(requireUniversityAdmin);
const mockCreateAdminClient = vi.mocked(createAdminClient);

function registerHandler(onCall?: MockHandler, auth?: AuthOverrides) {
  const mock = createSupabaseMock({
    onCall:
      onCall ??
      ((call) => {
        if (call.table === "departments") {
          return { data: { id: DEPARTMENT_ID }, error: null };
        }
        return {};
      }),
    auth,
  });
  mockCreateAdminClient.mockReturnValue(mock.client as never);
  return mock;
}

const baseBody = {
  full_name: "Dr. Ada Lovelace",
  email: "ada@aaua.edu.ng",
  role: "lecturer",
  department_id: DEPARTMENT_ID,
  university_id: UNIVERSITY_ID,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireUniversityAdmin.mockResolvedValue(null);
});

describe("POST /api/create-staff", () => {
  it("rejects anonymous requests with 401 and creates nothing", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(res.status).toBe(401);
    expect(mock.calls).toEqual([]);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("rejects a caller without authority over the university with 403", async () => {
    mockRequireUniversityAdmin.mockResolvedValue(
      NextResponse.json({ error: "Unauthorized" }, { status: 403 }),
    );
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(res.status).toBe(403);
    expect(mock.calls).toEqual([]);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it.each(["uniflow_admin", "university_admin", "UNIFLOW_ADMIN"])(
    "refuses to provision the privileged role %s even when sent directly",
    async (role) => {
      const mock = registerHandler();

      const res = await POST(
        jsonRequest("http://localhost/api/create-staff", { ...baseBody, role }),
      );

      expect(res.status).toBe(403);
      expect(mock.calls).toEqual([]);
      expect(mock.admin.createUser).not.toHaveBeenCalled();
    },
  );

  it("rejects unsupported roles with 400 and no side effects", async () => {
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        role: "superuser",
      }),
    );

    expect(res.status).toBe(400);
    expect(mock.calls).toEqual([]);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("rejects invalid input before provisioning", async () => {
    const mock = registerHandler();

    const missingUniversity = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        university_id: undefined,
      }),
    );
    expect(missingUniversity.status).toBe(400);

    const missingName = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        full_name: "   ",
      }),
    );
    expect(missingName.status).toBe(400);

    const badEmail = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        email: "not-an-email",
      }),
    );
    expect(badEmail.status).toBe(400);

    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("requires a valid level for student accounts", async () => {
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        role: "student",
        level: 600,
      }),
    );

    expect(res.status).toBe(400);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("rejects a department from another university", async () => {
    const mock = registerHandler((call) => {
      if (call.table === "departments") {
        return { data: null, error: null };
      }
      return {};
    });
    // Even if the department query were satisfied, the tenant filter must be applied.
    const deptCall = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(deptCall.status).toBe(400);
    const query = mock.calls.find((call) => call.table === "departments");
    expect(filterValue(query!, "university_id")).toBe(UNIVERSITY_ID);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("creates a valid lecturer profile scoped to the caller's university", async () => {
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      success: true,
      emailSent: true,
      email: "ada@aaua.edu.ng",
    });

    const insert = mock.calls.find(
      (call) => call.table === "profiles" && call.action === "insert",
    );
    expect(insert?.payload).toMatchObject({
      role: "lecturer",
      university_id: UNIVERSITY_ID,
      department_id: DEPARTMENT_ID,
      level: null,
    });
  });

  it("stores a valid student level", async () => {
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", {
        ...baseBody,
        role: "student",
        level: 300,
      }),
    );

    expect(res.status).toBe(200);
    const insert = mock.calls.find(
      (call) => call.table === "profiles" && call.action === "insert",
    );
    expect(insert?.payload).toMatchObject({ role: "student", level: 300 });
  });

  it("rolls back the auth user when the profile insert fails", async () => {
    const mock = registerHandler((call) => {
      if (call.table === "departments") {
        return { data: { id: DEPARTMENT_ID }, error: null };
      }
      if (call.table === "profiles" && call.action === "insert") {
        return { error: { message: "duplicate profile" } };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(res.status).toBe(500);
    expect(mock.admin.deleteUser).toHaveBeenCalledWith("new-user-id");
  });

  it("reports success with emailSent=false when the reset email fails", async () => {
    const mock = registerHandler(undefined, {
      resetPasswordForEmail: async () => ({ data: null, error: { message: "smtp down" } }),
    });

    const res = await POST(
      jsonRequest("http://localhost/api/create-staff", baseBody),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, emailSent: false });
    expect(mock.admin.deleteUser).not.toHaveBeenCalled();
  });
});
