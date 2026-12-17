import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { jsonRequest, filterValue } from "./helpers/supabase-mock";

vi.mock("@/lib/supabase-admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({
  requireSuperAdmin: vi.fn(),
  requireUniversityAdmin: vi.fn(),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(),
  universityRejectedEmail: vi.fn(() => "<html>rejected</html>"),
}));

import { createAdminClient } from "@/lib/supabase-admin";
import { requireSuperAdmin } from "@/lib/api-auth";
import { sendEmail } from "@/lib/email";
import {
  createSupabaseMock,
  type AuthOverrides,
  type MockHandler,
} from "./helpers/supabase-mock";
import { POST } from "@/app/api/reject-university/route";

const REGISTRATION_ID = "11111111-1111-4111-8111-111111111111";
const mockRequireSuperAdmin = vi.mocked(requireSuperAdmin);
const mockCreateAdminClient = vi.mocked(createAdminClient);
const mockSendEmail = vi.mocked(sendEmail);

function registerHandler(onCall?: MockHandler, auth?: AuthOverrides) {
  const mock = createSupabaseMock({ onCall, auth });
  mockCreateAdminClient.mockReturnValue(mock.client as never);
  return mock;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireSuperAdmin.mockResolvedValue(null);
  mockSendEmail.mockResolvedValue(undefined);
});

describe("POST /api/reject-university", () => {
  it("rejects anonymous requests with 401 and no side effects", async () => {
    mockRequireSuperAdmin.mockResolvedValue(
      NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    );
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(401);
    expect(mock.calls).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("rejects an authenticated non-admin with 403 and no side effects", async () => {
    mockRequireSuperAdmin.mockResolvedValue(
      NextResponse.json({ error: "Unauthorized" }, { status: 403 }),
    );
    const mock = registerHandler();

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(403);
    expect(mock.calls).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("validates the registration id and reason before touching the database", async () => {
    const mock = registerHandler();

    const badId = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: "not-a-uuid",
        reason: "Incomplete documents",
      }),
    );
    expect(badId.status).toBe(400);

    const emptyReason = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "   ",
      }),
    );
    expect(emptyReason.status).toBe(400);

    expect(mock.calls).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("rejects a valid pending registration and emails the committed reason", async () => {
    const mock = registerHandler((call) => {
      if (call.table === "university_registrations" && call.action === "select") {
        return {
          data: {
            university_name: "AAUA",
            official_email: "registrar@aaua.edu.ng",
            status: "pending",
          },
          error: null,
        };
      }
      if (call.table === "university_registrations" && call.action === "update") {
        return { data: [{ id: REGISTRATION_ID }], error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      emailSent: true,
      registrationId: REGISTRATION_ID,
    });

    const update = mock.calls.find(
      (call) => call.table === "university_registrations" && call.action === "update",
    );
    expect(update?.payload).toEqual({
      status: "rejected",
      rejection_reason: "Incomplete documents",
    });
    expect(filterValue(update!, "id")).toBe(REGISTRATION_ID);
    // Transition is guarded in the query itself.
    expect(filterValue(update!, "status")).toBe("pending");

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockSendEmail.mock.calls[0][0]).toBe("registrar@aaua.edu.ng");
    expect(mockSendEmail.mock.calls[0][2]).toBe("<html>rejected</html>");
  });

  it("returns 404 and sends no email when the registration does not exist", async () => {
    const mock = registerHandler((call) => {
      if (call.action === "select") {
        return { data: null, error: { message: "no rows" } };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(404);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 409 without updating when the registration is not pending", async () => {
    const mock = registerHandler((call) => {
      if (call.action === "select") {
        return {
          data: {
            university_name: "AAUA",
            official_email: "registrar@aaua.edu.ng",
            status: "approved",
          },
          error: null,
        };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(409);
    expect(mock.calls.some((call) => call.action === "update")).toBe(false);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 500 and sends no email when the update fails", async () => {
    registerHandler((call) => {
      if (call.action === "select") {
        return {
          data: {
            university_name: "AAUA",
            official_email: "registrar@aaua.edu.ng",
            status: "pending",
          },
          error: null,
        };
      }
      if (call.action === "update") {
        return { data: null, error: { message: "permission denied" } };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(500);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 409 and sends no email when the conditional update changes no row", async () => {
    registerHandler((call) => {
      if (call.action === "select") {
        return {
          data: {
            university_name: "AAUA",
            official_email: "registrar@aaua.edu.ng",
            status: "pending",
          },
          error: null,
        };
      }
      if (call.action === "update") {
        return { data: [], error: null };
      }
      return {};
    });

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(409);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("reports success with emailSent=false when the committed update cannot be emailed", async () => {
    registerHandler((call) => {
      if (call.action === "select") {
        return {
          data: {
            university_name: "AAUA",
            official_email: "registrar@aaua.edu.ng",
            status: "pending",
          },
          error: null,
        };
      }
      if (call.action === "update") {
        return { data: [{ id: REGISTRATION_ID }], error: null };
      }
      return {};
    });
    mockSendEmail.mockRejectedValue(new Error("Resend down"));

    const res = await POST(
      jsonRequest("http://localhost/api/reject-university", {
        registrationId: REGISTRATION_ID,
        reason: "Incomplete documents",
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      emailSent: false,
      registrationId: REGISTRATION_ID,
    });
  });
});
