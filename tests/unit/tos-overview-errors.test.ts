import { afterEach, describe, expect, it, vi } from "vitest";
import { getTosUnavailableMessage, loadTosOverview, type TosUnavailableReason } from "../../src/lib/tos/overview";
import type { SupabaseClient } from "@supabase/supabase-js";

afterEach(() => vi.restoreAllMocks());

type QueryResult = { data: unknown; error: { code: string; message?: string } | null };

function clientFor(results: Record<string, QueryResult>) {
  return {
    from(table: string) {
      const result = results[table] ?? { data: [], error: null };
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        order: () => builder,
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

describe("TOS overview unavailable messages", () => {
  it("only describes the schema as missing for an explicit missing-relation failure", () => {
    const message = getTosUnavailableMessage("reference_schema_missing");

    expect(message).toContain("reference tables are not available");
    expect(getTosUnavailableMessage("reference_query_failed")).not.toContain("migration");
    expect(getTosUnavailableMessage("reference_api_schema_missing")).toContain("Data API schema cache");
  });

  it("distinguishes absent blueprint data from query failures", () => {
    expect(getTosUnavailableMessage("active_blueprint_missing")).toContain("No active PRC Table of Specifications");
    expect(getTosUnavailableMessage("blueprint_subjects_missing")).toContain("no subject definitions");
    expect(getTosUnavailableMessage("reference_query_failed")).toContain("query failed");
  });

  it("gives actionable messages for downstream query failures without implying missing migrations", () => {
    const queryFailures: TosUnavailableReason[] = [
      "account_data_query_failed",
      "coverage_query_failed",
      "source_query_failed",
      "material_data_query_failed",
      "review_data_query_failed",
      "curriculum_data_query_failed",
    ];

    for (const reason of queryFailures) {
      const message = getTosUnavailableMessage(reason);
      expect(message).toContain("Refresh the page");
      expect(message).not.toContain("migration");
      expect(message).not.toContain("not installed");
    }
  });

  it("classifies the failing query instead of returning the former migration message", async () => {
    const diagnostic = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const overlayDiagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const missingTable = await loadTosOverview(clientFor({
      exam_blueprints: { data: null, error: { code: "42P01", message: "relation public.exam_blueprints does not exist" } },
    }), "student-id");
    expect(missingTable.unavailableReason).toBe("reference_schema_missing");
    expect(diagnostic).toHaveBeenCalledWith(`[tos-overview] query_failed ${JSON.stringify({
      query: "load_active_blueprint",
      relation: "exam_blueprints",
      operation: "select_one",
      code: "42P01",
      message: "relation public.exam_blueprints does not exist",
    })}`);
    expect(overlayDiagnostic).not.toHaveBeenCalled();

    const queryFailure = await loadTosOverview(clientFor({
      exam_blueprints: { data: { id: "blueprint-id" }, error: null },
      exam_blueprint_subjects: { data: null, error: { code: "42501" } },
    }), "student-id");
    expect(queryFailure.unavailableReason).toBe("reference_query_failed");
    expect(queryFailure.message).not.toContain("migration");

    const cacheFailure = await loadTosOverview(clientFor({
      exam_blueprints: { data: null, error: { code: "PGRST205" } },
    }), "student-id");
    expect(cacheFailure.unavailableReason).toBe("reference_api_schema_missing");

    const absentBlueprint = await loadTosOverview(clientFor({
      exam_blueprints: { data: null, error: null },
    }), "student-id");
    expect(absentBlueprint.unavailableReason).toBe("active_blueprint_missing");
  });

  it("logs the precise query failure with a sanitized message and no credential-like values", async () => {
    const diagnostic = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const result = await loadTosOverview(clientFor({
      exam_blueprints: {
        data: null,
        error: {
          code: "PGRST205",
          message: "Could not find table 'public.exam_blueprints' for user@example.test, Bearer secret-value, https://internal.example/path",
        },
      },
    }), "student-id");

    expect(result.unavailableReason).toBe("reference_api_schema_missing");
    const log = String(diagnostic.mock.calls[0]?.[0]);
    expect(log).toContain('"relation":"exam_blueprints"');
    expect(log).toContain('"operation":"select_one"');
    expect(log).toContain('"code":"PGRST205"');
    expect(log).toContain("[redacted-email]");
    expect(log).toContain("Bearer [redacted]");
    expect(log).toContain("[redacted-url]");
    expect(log).not.toContain("user@example.test");
    expect(log).not.toContain("secret-value");
    expect(log).not.toContain("internal.example");
  });

  it("identifies failures in account-scoped data separately from reference setup", async () => {
    const result = await loadTosOverview(clientFor({
      exam_blueprints: { data: { id: "blueprint-id" }, error: null },
      exam_blueprint_subjects: { data: [{ id: "subject-id" }], error: null },
      materials: { data: null, error: { code: "42501" } },
      user_material_tos_mappings: { data: [], error: null },
      exam_competencies: { data: [], error: null },
    }), "student-id");

    expect(result.unavailableReason).toBe("account_data_query_failed");
    expect(result.message).toContain("account-data query failed");
  });
});
