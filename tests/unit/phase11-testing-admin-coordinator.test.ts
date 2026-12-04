import { describe, expect, it } from "vitest";
import {
  executeTestingAdminQuery,
  validateCoordinatorQuery,
  type AdminQuery,
} from "../../scripts/phase11/testing-admin-coordinator";
import { createTestingRunManifest, TESTING_SUPABASE_URL, type QuotaSnapshot } from "../../scripts/phase11/testing-admin-contract";
import {
  assertTestingAclPreflight,
  testingAclPreflightSql,
  type TestingAclPreflight,
} from "../../scripts/phase11/testing-admin-preflight";
import { validateTestingCoordinatorEnvironment } from "../integration/e2e/phase11-testing-coordinator-client";

const runId = "c1b2a3d4-e5f6-4789-8abc-1234567890ab";
const ownerA = "11111111-1111-4111-8111-111111111111";
const ownerB = "22222222-2222-4222-8222-222222222222";
const externalOwner = "33333333-3333-4333-8333-333333333333";
const quota: QuotaSnapshot = {
  id: true,
  app_limit: 20,
  user_limit: 5,
  window_minutes: 60,
  reservation_timeout_minutes: 10,
  updated_at: "2026-12-04T06:49:39.000Z",
};

function preparedManifest() {
  const manifest = createTestingRunManifest(runId, quota, "2026-12-04T06:49:39.000Z");
  manifest.state = "prepared";
  manifest.owners[0].id = ownerA;
  manifest.owners[1].id = ownerB;
  return manifest;
}

function query(overrides: Partial<AdminQuery> = {}): AdminQuery {
  return {
    runId,
    table: "materials",
    mode: "select",
    selection: "id",
    returnSelection: null,
    filters: [],
    ordering: [],
    maximumRows: null,
    values: null,
    conflictColumns: [],
    exactCount: false,
    headOnly: false,
    ...overrides,
  };
}

describe("Phase 11 Testing coordinator boundaries", () => {
  it("accepts only a loopback coordinator, exact Testing project, run ID, and ephemeral capability", () => {
    expect(validateTestingCoordinatorEnvironment({
      AI_ENABLED: "false",
      PHASE7_TEST_SUPABASE_URL: TESTING_SUPABASE_URL,
      PHASE11_TESTING_COORDINATOR_ENABLED: "true",
      PHASE11_TESTING_COORDINATOR_URL: "http://127.0.0.1:49152",
      PHASE11_TESTING_COORDINATOR_TOKEN: "a".repeat(64),
      PHASE11_TESTING_RUN_ID: runId,
    })).toEqual({ url: "http://127.0.0.1:49152", token: "a".repeat(64), runId });
    expect(() => validateTestingCoordinatorEnvironment({
      AI_ENABLED: "false",
      PHASE7_TEST_SUPABASE_URL: "https://production.supabase.co",
      PHASE11_TESTING_COORDINATOR_ENABLED: "true",
      PHASE11_TESTING_COORDINATOR_URL: "http://127.0.0.1:49152",
      PHASE11_TESTING_COORDINATOR_TOKEN: "a".repeat(64),
      PHASE11_TESTING_RUN_ID: runId,
    })).toThrow();
    expect(() => validateTestingCoordinatorEnvironment({
      AI_ENABLED: "false",
      PHASE7_TEST_SUPABASE_URL: TESTING_SUPABASE_URL,
      PHASE11_TESTING_COORDINATOR_ENABLED: "true",
      PHASE11_TESTING_COORDINATOR_URL: "http://192.168.1.20:49152",
      PHASE11_TESTING_COORDINATOR_TOKEN: "a".repeat(64),
      PHASE11_TESTING_RUN_ID: runId,
    })).toThrow();
    expect(() => validateTestingCoordinatorEnvironment({
      AI_ENABLED: "false",
      PHASE7_TEST_SUPABASE_URL: TESTING_SUPABASE_URL,
      PHASE11_TESTING_COORDINATOR_ENABLED: "true",
      PHASE11_TESTING_COORDINATOR_URL: "http://user:pass@127.0.0.1:49152",
      PHASE11_TESTING_COORDINATOR_TOKEN: "a".repeat(64),
      PHASE11_TESTING_RUN_ID: runId,
    })).toThrow();
    expect(() => validateTestingCoordinatorEnvironment({
      AI_ENABLED: "false",
      PHASE7_TEST_SUPABASE_URL: TESTING_SUPABASE_URL,
      PHASE11_TESTING_COORDINATOR_ENABLED: "true",
      PHASE11_TESTING_COORDINATOR_URL: "http://127.0.0.1:49152",
      PHASE11_TESTING_COORDINATOR_TOKEN: "a".repeat(64),
      PHASE11_TESTING_RUN_ID: runId,
      PHASE11_TESTING_ADMIN_DATABASE_URL: "must-not-reach-playwright",
    })).toThrow("must not be present");
  });

  it("rejects cross-run descriptors, broad mutations, static-table writes, and unfiltered deletion", () => {
    const manifest = preparedManifest();
    expect(() => validateCoordinatorQuery(query({ runId: externalOwner }), manifest)).toThrow();
    expect(() => validateCoordinatorQuery(query({
      table: "exam_blueprints",
      mode: "update",
      values: { title: "not allowed" },
      filters: [{ column: "id", operator: "=", value: "x" }],
    }), manifest)).toThrow("read-only");
    expect(() => validateCoordinatorQuery(query({
      table: "assessment_attempt_answer_keys",
      mode: "insert",
      values: { owner_id: ownerA },
    }), manifest)).toThrow("authenticated application workflow");
    expect(() => validateCoordinatorQuery(query({ mode: "delete" }), manifest)).toThrow("Unfiltered");
    expect(() => validateCoordinatorQuery(query({
      table: "ai_quota_config",
      mode: "update",
      filters: [{ column: "id", operator: "=", value: true }],
      values: { owner_id: ownerA },
    }), manifest)).toThrow("Quota updates");
  });

  it("adds a synthetic-owner predicate even when a caller filters for another owner", async () => {
    const manifest = preparedManifest();
    const statements: string[] = [];
    const result = await executeTestingAdminQuery(
      query({ filters: [{ column: "owner_id", operator: "=", value: externalOwner }] }),
      manifest,
      (sql) => {
        statements.push(sql);
        return "[]";
      },
      async () => undefined,
    );
    expect(result.error).toBeNull();
    expect(statements.at(-1)).toContain(`"owner_id" = any(array['${ownerA}'::uuid, '${ownerB}'::uuid]::uuid[])`);
    expect(statements.at(-1)).toContain(`"owner_id" = '${externalOwner}'`);
  });

  it("does not issue SQL when an insert names an owner outside the run manifest", async () => {
    const manifest = preparedManifest();
    const statements: string[] = [];
    const result = await executeTestingAdminQuery(
      query({ mode: "insert", values: { owner_id: externalOwner, title: "synthetic" } }),
      manifest,
      (sql) => { statements.push(sql); return ""; },
      async () => undefined,
    );
    expect(result.error).not.toBeNull();
    expect(statements).toEqual([]);
  });

  it("guards upsert conflict updates to the prepared synthetic owners", async () => {
    const manifest = preparedManifest();
    const statements: string[] = [];
    const request = query({
      table: "smart_review_recommendations",
      mode: "upsert",
      values: { id: "55555555-5555-4555-8555-555555555555", owner_id: ownerA, reason: "synthetic" },
      conflictColumns: ["id"],
    });
    expect(() => validateCoordinatorQuery(request, manifest)).not.toThrow();
    await executeTestingAdminQuery(
      request,
      manifest,
      (sql) => {
        statements.push(sql);
        return sql.includes("format_type") ? "uuid" : "[]";
      },
      async () => undefined,
    );
    expect(statements.at(-1)).toContain(`where public."smart_review_recommendations"."owner_id" = any(array['${ownerA}'::uuid, '${ownerB}'::uuid]::uuid[])`);
  });

  it("requires the complete 42-table and 18-RPC contract before administration", () => {
    const sql = testingAclPreflightSql();
    expect(sql).toContain("'create_ai_generation_job'");
    expect(sql).toContain("'refresh_phase9_smart_review'");
    expect(sql).toContain("'mastery_snapshots', false, true, false, false");
    const baseline: TestingAclPreflight = {
      table_count: 42,
      rls_table_count: 42,
      table_mismatches: 0,
      column_mismatches: 0,
      runtime_rpc_count: 18,
      runtime_rpc_mismatches: 0,
      internal_function_mismatches: 0,
      trigger_function_mismatches: 0,
      missing_explicit_function_acls: 0,
      admin_role_is_scoped: true,
      migration_count: 15,
      has_target_migration: true,
      global_api_defaults: 0,
      scoped_api_defaults: 0,
      implicit_public_function_execute: true,
      quota,
    };
    expect(() => assertTestingAclPreflight(baseline)).not.toThrow();
    expect(() => assertTestingAclPreflight({ ...baseline, runtime_rpc_count: 17 })).toThrow();
  });
});
