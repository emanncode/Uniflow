import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { jsonRequest, filterValue } from "./helpers/supabase-mock";

vi.mock("@/lib/supabase-admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({
  requireSuperAdmin: vi.fn(),
  requireUniversityAdmin: vi.fn(),
}));
vi.mock("@/lib/email", () => ({
  normalizeOrThrow: vi.fn((email: string) => email.trim().toLowerCase()),
  sendEmail: vi.fn(async () => undefined),
  universityApprovedEmail: vi.fn(() => "<html>approved</html>"),
}));
vi.mock("@/lib/password-reset", () => ({
  universityAdminPasswordResetUrl: vi.fn(() => "https://example.test/reset"),
}));

import { createAdminClient } from "@/lib/supabase-admin";
import { requireSuperAdmin } from "@/lib/api-auth";
import { sendEmail } from "@/lib/email";
import { createSupabaseMock } from "./helpers/supabase-mock";
import { POST } from "@/app/api/approve-university/route";

const REGISTRATION_ID = "11111111-1111-4111-8111-111111111111";
const mockRequireSuperAdmin = vi.mocked(requireSuperAdmin);
const mockCreateAdminClient = vi.mocked(createAdminClient);
const mockSendEmail = vi.mocked(sendEmail);

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireSuperAdmin.mockResolvedValue(null);
});

describe("POST /api/approve-university", () => {
  it("rejects anonymous requests with 401 and creates nothing", async () => {
    mockRequireSuperAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = createSupabaseMock();
    mockCreateAdminClient.mockReturnValue(mock.client as never);

    const res = await POST(
      jsonRequest("http://localhost/api/approve-university", {
        registrationId: REGISTRATION_ID,
      }),
    );

    expect(res.status).toBe(401);
    expect(mock.calls).toEqual([]);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
  });

  it("validates the registration id before touching the database", async () => {
    const mock = createSupabaseMock();
    mockCreateAdminClient.mockReturnValue(mock.client as never);

    const res = await POST(
      jsonRequest("http://localhost/api/approve-university", {
        registrationId: "nope",
      }),
    );

    expect(res.status).toBe(400);
    expect(mock.calls).toEqual([]);
  });

  it("returns 409 for a registration that is not pending", async () => {
    const mock = createSupabaseMock({
      onCall: () => ({
        data: {
          id: REGISTRATION_ID,
          status: "approved",
          official_email: "admin@aaua.edu.ng",
        },
        error: null,
      }),
    });
    mockCreateAdminClient.mockReturnValue(mock.client as never);

    const res = await POST(
      jsonRequest("http://localhost/api/approve-university", {
        registrationId: REGISTRATION_ID,
      }),
    );

    expect(res.status).toBe(409);
    expect(mock.admin.createUser).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("guards the approval transition in the update query", async () => {
    const mock = createSupabaseMock({
      onCall: (call) => {
        if (call.table === "university_registrations" && call.action === "select") {
          return {
            data: {
              id: REGISTRATION_ID,
              status: "pending",
              university_name: "AAUA",
              short_name: "aaua",
              country: "NG",
              state: "Ondo",
              contact_person_name: "Registrar",
              official_email: "admin@aaua.edu.ng",
            },
            error: null,
          };
        }
        if (call.table === "universities") {
          return { data: { id: "uni-1" }, error: null };
        }
        if (call.table === "university_registrations" && call.action === "update") {
          return { data: [{ id: REGISTRATION_ID }], error: null };
        }
        return {};
      },
    });
    mockCreateAdminClient.mockReturnValue(mock.client as never);

    const res = await POST(
      jsonRequest("http://localhost/api/approve-university", {
        registrationId: REGISTRATION_ID,
      }),
    );

    expect(res.status).toBe(200);
    const update = mock.calls.find(
      (call) => call.table === "university_registrations" && call.action === "update",
    );
    expect(filterValue(update!, "status")).toBe("pending");
    expect(await res.clone().json()).toMatchObject({ success: true, emailSent: true });
  });
});
