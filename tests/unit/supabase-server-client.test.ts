import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieStore: {
    getAll: vi.fn(),
    set: vi.fn(),
  },
  cookies: vi.fn(),
  createServerClient: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: mocks.createServerClient,
}));
vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

import { createClient, createTrustedServerClient } from "@/lib/supabase/server";

function createJwt(role: string) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role, exp: 4102444800 })}.test-signature`;
}

describe("Supabase server client separation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:56001");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "local-publishable-key");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", createJwt("service_role"));

    mocks.cookieStore.getAll.mockReturnValue([{
      name: "sb-local-auth-token",
      value: createJwt("authenticated"),
    }]);
    mocks.cookies.mockResolvedValue(mocks.cookieStore);
    mocks.createServerClient.mockImplementation((url, key, options) => ({ url, key, options }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("keeps an authenticated SSR cookie out of the trusted RPC authorization", async () => {
    let authorizationRole: string | null = null;
    let forwardedCookie: string | null = null;
    const fetchMock: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      const authorization = headers.get("authorization");
      if (authorization) {
        const token = authorization.replace(/^Bearer\s+/i, "");
        const payload = token.split(".")[1];
        authorizationRole = JSON.parse(Buffer.from(payload, "base64url").toString()).role;
      }
      forwardedCookie = headers.get("cookie");
      return new Response(JSON.stringify({ ok: false, error: "invalid_mode" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    vi.stubGlobal("fetch", fetchMock);

    const authenticatedClient = await createClient();
    const userOptions = mocks.createServerClient.mock.calls[0]?.[2];
    expect(userOptions.cookies.getAll()).toEqual([{
      name: "sb-local-auth-token",
      value: expect.any(String),
    }]);

    const trustedClient = createTrustedServerClient();
    expect(trustedClient).not.toBe(authenticatedClient);
    expect(trustedClient).not.toBeNull();

    const { data, error } = await trustedClient!.rpc("start_assessment_attempt", {
      p_owner_id: "00000000-0000-4000-8000-000000000001",
      p_review_session_id: "00000000-0000-4000-8000-000000000002",
      p_mode_code: "invalid",
      p_duration_seconds: null,
    });

    expect(error).toBeNull();
    expect(data).toEqual({ ok: false, error: "invalid_mode" });
    expect(authorizationRole).toBe("service_role");
    expect(forwardedCookie).toBeNull();
  });
});
