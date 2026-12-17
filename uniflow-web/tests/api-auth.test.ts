import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(),
  canManageUniversityWithSession: vi.fn(),
}));

import { getSession, canManageUniversityWithSession } from "@/lib/auth";
import { requireSuperAdmin, requireUniversityAdmin } from "@/lib/api-auth";

const mockGetSession = vi.mocked(getSession);
const mockCanManage = vi.mocked(canManageUniversityWithSession);

const UNIVERSITY_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireSuperAdmin", () => {
  it("returns 401 when there is no session", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await requireSuperAdmin();
    expect(res?.status).toBe(401);
  });

  it("returns 403 for an authenticated non-platform-admin", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1" },
      profile: { role: "university_admin", university_id: UNIVERSITY_ID },
    } as never);
    const res = await requireSuperAdmin();
    expect(res?.status).toBe(403);
  });

  it("returns 403 when the profile is missing", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1" },
      profile: null,
    } as never);
    const res = await requireSuperAdmin();
    expect(res?.status).toBe(403);
  });

  it("passes for a uniflow_admin", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1" },
      profile: { role: "uniflow_admin", university_id: null },
    } as never);
    expect(await requireSuperAdmin()).toBeNull();
  });
});

describe("requireUniversityAdmin", () => {
  it("returns 400 when university_id is missing", async () => {
    expect((await requireUniversityAdmin(null))?.status).toBe(400);
    expect((await requireUniversityAdmin(""))?.status).toBe(400);
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it("returns 401 when there is no session", async () => {
    mockGetSession.mockResolvedValue(null);
    expect((await requireUniversityAdmin(UNIVERSITY_ID))?.status).toBe(401);
  });

  it("returns 403 when the caller cannot manage the university", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1" },
      profile: { role: "university_admin", university_id: "other" },
    } as never);
    mockCanManage.mockResolvedValue(false);
    expect((await requireUniversityAdmin(UNIVERSITY_ID))?.status).toBe(403);
  });

  it("passes when the caller can manage the university", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "u1" },
      profile: { role: "university_admin", university_id: UNIVERSITY_ID },
    } as never);
    mockCanManage.mockResolvedValue(true);
    expect(await requireUniversityAdmin(UNIVERSITY_ID)).toBeNull();
  });
});
