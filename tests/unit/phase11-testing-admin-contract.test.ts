import { describe, expect, it } from "vitest";
import {
  assertNoTestingAdminCredentials,
  assertTestingStoragePath,
  createTestingAppEnvironmentOverrides,
  createPsqlScript,
  createTestingRunManifest,
  resolveTestingCleanupOwner,
  sameTestingQuota,
  TESTING_ADMIN_DATABASE_CA,
  TESTING_PROJECT_REF,
  TESTING_SUPABASE_URL,
  validateTestingDatabaseEnvironment,
  validateTestingAdminEnvironment,
  validateTestingRunManifest,
  type Environment,
  type QuotaSnapshot,
} from "../../scripts/phase11/testing-admin-contract";

const runId = "c1b2a3d4-e5f6-4789-8abc-1234567890ab";
const quota: QuotaSnapshot = {
  id: true,
  app_limit: 20,
  user_limit: 5,
  window_minutes: 60,
  reservation_timeout_minutes: 10,
  updated_at: "2026-12-04T06:49:39.000Z",
};

function approvedEnvironment(): Environment {
  return {
    PHASE11_TESTING_ADMIN_APPROVED: "true",
    PHASE11_TESTING_PROJECT_REF: TESTING_PROJECT_REF,
    PHASE11_TESTING_SUPABASE_URL: TESTING_SUPABASE_URL,
    PHASE11_TESTING_ADMIN_AUTH_KEY: "synthetic-testing-auth-admin-key",
    PHASE11_TESTING_ADMIN_DATABASE_URL:
      "postgresql://phase11_testing_admin:synthetic%40database-password@db.wuotozejmcgnqclsdufx.supabase.co:5432/postgres?sslmode=verify-full",
    PHASE11_TESTING_ADMIN_SSLROOTCERT: TESTING_ADMIN_DATABASE_CA,
    AI_ENABLED: "false",
  };
}

describe("Phase 11 Testing administrator isolation contract", () => {
  it("accepts only the exact Testing endpoint with a separate administrator credential", () => {
    const result = validateTestingAdminEnvironment(approvedEnvironment());
    expect(result.databaseUrl.hostname).toBe("db.wuotozejmcgnqclsdufx.supabase.co");
    expect(result.authAdminKey).toBe("synthetic-testing-auth-admin-key");
  });

  it("allows the query coordinator to use only the scoped database role without the Auth-admin key", () => {
    const env = approvedEnvironment();
    delete env.PHASE11_TESTING_ADMIN_AUTH_KEY;
    expect(validateTestingDatabaseEnvironment(env).hostname)
      .toBe("db.wuotozejmcgnqclsdufx.supabase.co");
  });

  it.each([
    ["wrong project", { PHASE11_TESTING_PROJECT_REF: "production-ref" }],
    ["wrong API endpoint", { PHASE11_TESTING_SUPABASE_URL: "https://production.supabase.co" }],
    ["wrong database host", {
      PHASE11_TESTING_ADMIN_DATABASE_URL:
        "postgresql://phase11_testing_admin:password@db.production.supabase.co:5432/postgres?sslmode=verify-full",
    }],
    ["broad postgres database role", {
      PHASE11_TESTING_ADMIN_DATABASE_URL:
        "postgresql://postgres:password@db.wuotozejmcgnqclsdufx.supabase.co:5432/postgres?sslmode=verify-full",
    }],
    ["duplicate TLS options", {
      PHASE11_TESTING_ADMIN_DATABASE_URL:
        "postgresql://phase11_testing_admin:password@db.wuotozejmcgnqclsdufx.supabase.co:5432/postgres?sslmode=verify-full&sslmode=verify-full",
    }],
    ["unverified TLS database URL", {
      PHASE11_TESTING_ADMIN_DATABASE_URL:
        "postgresql://phase11_testing_admin:password@db.wuotozejmcgnqclsdufx.supabase.co:5432/postgres?sslmode=require",
    }],
    ["Production environment binding", { PRODUCTION_DATABASE_URL: "configured" }],
    ["AI enabled", { AI_ENABLED: "true" }],
    ["provider credential present", { GROQ_API_KEY: "synthetic-provider-key" }],
    ["runtime credential present", { PHASE7_TEST_SERVICE_ROLE_KEY: "synthetic-testing-runtime-key" }],
  ])("rejects %s", (_reason, overrides) => {
    expect(() => validateTestingAdminEnvironment({
      ...approvedEnvironment(),
      ...overrides,
    })).toThrow();
  });

  it("passes the TLS connection through stdin instead of exposing credentials in the client environment", () => {
    const env = approvedEnvironment();
    const databaseUrl = validateTestingAdminEnvironment(env).databaseUrl;
    const script = createPsqlScript(databaseUrl, "select 1;");
    expect(script).toContain("sslmode=verify-full");
    expect(script).toContain(encodeURIComponent("synthetic@database-password"));
    expect(script).toContain(encodeURIComponent(TESTING_ADMIN_DATABASE_CA));
    expect(script).toContain("select 1;");
    expect(script).not.toContain("PHASE11_TESTING_ADMIN_AUTH_KEY");
    expect(script).not.toContain("PHASE7_TEST_SERVICE_ROLE_KEY");
  });

  it("rejects Testing administrative variables in an application or Playwright environment", () => {
    expect(() => assertNoTestingAdminCredentials({
      PHASE11_TESTING_ADMIN_AUTH_KEY: "synthetic-secret",
    })).toThrow("must not be present");
    expect(() => assertNoTestingAdminCredentials({
      PHASE11_TESTING_ADMIN_DATABASE_URL: "postgresql://synthetic",
    })).toThrow("must not be present");
    expect(() => assertNoTestingAdminCredentials({
      PHASE7_TEST_SERVICE_ROLE_KEY: "synthetic-runtime-key",
      AI_ENABLED: "false",
    })).not.toThrow();
  });

  it("clears every inherited admin, coordinator, and setup credential from the app-server environment", () => {
    expect(createTestingAppEnvironmentOverrides({
      PHASE11_TESTING_ADMIN_AUTH_KEY: "synthetic-auth-secret",
      PHASE11_TESTING_ADMIN_DATABASE_URL: "postgresql://synthetic",
      PHASE11_TESTING_COORDINATOR_TOKEN: "synthetic-capability",
      PHASE11_TESTING_OWNER_A_PASSWORD: "synthetic-owner-secret",
      PHASE11_TESTING_PROJECT_REF: "test-ref",
      PHASE11_TESTING_SUPABASE_URL: "https://test.supabase.co",
      AI_ENABLED: "false",
    })).toEqual({
      PHASE11_TESTING_ADMIN_AUTH_KEY: "",
      PHASE11_TESTING_ADMIN_DATABASE_URL: "",
      PHASE11_TESTING_COORDINATOR_TOKEN: "",
      PHASE11_TESTING_OWNER_A_PASSWORD: "",
      PHASE11_TESTING_PROJECT_REF: "",
      PHASE11_TESTING_SUPABASE_URL: "",
    });
  });

  it("accepts only run-scoped manifests without extra credential or identity fields", () => {
    const manifest = createTestingRunManifest(runId, quota, "2026-12-04T06:49:39.000Z");
    expect(validateTestingRunManifest(manifest)).toEqual(manifest);

    expect(() => validateTestingRunManifest({
      ...manifest,
      targetProjectRef: "production-ref",
    })).toThrow("approved run format");
    expect(() => validateTestingRunManifest({
      ...manifest,
      PHASE11_TESTING_ADMIN_AUTH_KEY: "synthetic-secret",
    })).toThrow("approved run format");
    expect(() => validateTestingRunManifest({
      ...manifest,
      owners: [{ ...manifest.owners[0], email: "someone@example.com" }, manifest.owners[1]],
    })).toThrow("synthetic owner identity");
    expect(() => validateTestingRunManifest({
      ...manifest,
      quotaBaseline: { ...quota, app_limit: -1 },
    })).toThrow("quota snapshot");
  });

  it("supports interrupted cleanup only for the manifest's exact synthetic owners", () => {
    const manifest = createTestingRunManifest(runId, quota, "2026-12-04T06:49:39.000Z");
    manifest.state = "cleanup-required";
    expect(validateTestingRunManifest(manifest).state).toBe("cleanup-required");
    expect(resolveTestingCleanupOwner({
      id: "11111111-1111-4111-8111-111111111111",
      email: manifest.owners[0].email,
      run_id: runId,
    }, manifest).id).toBe("11111111-1111-4111-8111-111111111111");
    expect(() => resolveTestingCleanupOwner({
      id: "22222222-2222-4222-8222-222222222222",
      email: "someone-else@example.test",
      run_id: runId,
    }, manifest)).toThrow("exact synthetic owner");
    expect(() => resolveTestingCleanupOwner({
      id: "22222222-2222-4222-8222-222222222222",
      email: manifest.owners[0].email,
      run_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    }, manifest)).toThrow("exact synthetic owner");
  });

  it("validates exact owner storage paths and complete quota snapshots before restoration", () => {
    const manifest = createTestingRunManifest(runId, quota, "2026-12-04T06:49:39.000Z");
    manifest.owners[0].id = "11111111-1111-4111-8111-111111111111";
    assertTestingStoragePath(manifest.owners[0].id, `${manifest.owners[0].id}/fixture.pdf`, manifest);
    expect(() => assertTestingStoragePath(
      manifest.owners[0].id!,
      "22222222-2222-4222-8222-222222222222/other.pdf",
      manifest,
    )).toThrow("exact synthetic owner");
    expect(() => assertTestingStoragePath(
      manifest.owners[0].id!,
      `${manifest.owners[0].id}/../other.pdf`,
      manifest,
    )).toThrow("exact synthetic owner");
    expect(sameTestingQuota(quota, { ...quota })).toBe(true);
    expect(sameTestingQuota(quota, { ...quota, updated_at: "2026-12-04T06:50:00.000Z" })).toBe(false);
  });
});
