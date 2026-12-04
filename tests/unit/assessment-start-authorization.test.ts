import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  createClient: vi.fn(),
  createTrustedServerClient: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/get-user", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
  createTrustedServerClient: mocks.createTrustedServerClient,
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import { startAssessmentAttempt } from "@/app/actions/assessment";

describe("assessment start authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`redirect:${path}`);
    });
  });

  it("checks ownership with the authenticated client and invokes start through the trusted client", async () => {
    const ownerId = "00000000-0000-4000-8000-000000000001";
    const reviewSessionId = "00000000-0000-4000-8000-000000000002";
    const sessionQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: reviewSessionId }, error: null }),
    };
    sessionQuery.select.mockReturnValue(sessionQuery);
    sessionQuery.eq.mockReturnValue(sessionQuery);
    const authenticatedClient = { from: vi.fn().mockReturnValue(sessionQuery), rpc: vi.fn() };
    const trustedClient = {
      rpc: vi.fn().mockResolvedValue({
        data: { ok: false, error: "invalid_mode" },
        error: null,
      }),
    };
    mocks.getAuthenticatedUser.mockResolvedValue({ id: ownerId });
    mocks.createClient.mockResolvedValue(authenticatedClient);
    mocks.createTrustedServerClient.mockReturnValue(trustedClient);

    const formData = new FormData();
    formData.set("reviewSessionId", reviewSessionId);
    formData.set("modeCode", "learning");

    await expect(startAssessmentAttempt(formData))
      .rejects.toThrow(`redirect:/review/${reviewSessionId}?assessment_error=invalid_mode`);

    expect(authenticatedClient.from).toHaveBeenCalledWith("review_sessions");
    expect(sessionQuery.eq).toHaveBeenNthCalledWith(1, "id", reviewSessionId);
    expect(sessionQuery.eq).toHaveBeenNthCalledWith(2, "owner_id", ownerId);
    expect(trustedClient.rpc).toHaveBeenCalledWith("start_assessment_attempt", {
      p_owner_id: ownerId,
      p_review_session_id: reviewSessionId,
      p_mode_code: "learning",
      p_duration_seconds: null,
    });
    expect(authenticatedClient.rpc).not.toHaveBeenCalled();
    expect(mocks.createTrustedServerClient).toHaveBeenCalledOnce();
  });
});
