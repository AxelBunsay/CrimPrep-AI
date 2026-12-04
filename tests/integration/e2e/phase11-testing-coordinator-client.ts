import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  assertNoTestingAdminCredentials,
  TESTING_PROJECT_REF,
  TESTING_SUPABASE_URL,
  type Environment,
} from "../../../scripts/phase11/testing-admin-contract";
import type { AdminFilter, AdminQuery, AdminQueryResult } from "../../../scripts/phase11/testing-admin-coordinator";

type QueryMode = AdminQuery["mode"];

class CoordinatorQuery {
  private mode: QueryMode = "select";
  private selection = "*";
  private returnSelection: string | null = null;
  private filters: AdminFilter[] = [];
  private ordering: AdminQuery["ordering"] = [];
  private maximumRows: number | null = null;
  private values: AdminQuery["values"] = null;
  private conflictColumns: string[] = [];
  private exactCount = false;
  private headOnly = false;

  constructor(private readonly table: string, private readonly runId: string, private readonly request: Requester) {}

  select(columns = "*", options?: { count?: string; head?: boolean }) {
    this.selection = columns;
    if (this.mode === "select") {
      this.exactCount = options?.count === "exact";
      this.headOnly = options?.head === true;
    } else {
      this.returnSelection = columns;
    }
    return this;
  }

  insert(values: NonNullable<AdminQuery["values"]>) { this.mode = "insert"; this.values = values; return this; }
  update(values: Record<string, unknown>) { this.mode = "update"; this.values = values; return this; }
  delete() { this.mode = "delete"; return this; }
  upsert(values: NonNullable<AdminQuery["values"]>, options?: { onConflict?: string }) {
    this.mode = "upsert";
    this.values = values;
    this.conflictColumns = (options?.onConflict ?? "").split(",").map((column) => column.trim()).filter(Boolean);
    return this;
  }

  eq(column: string, value: unknown) { return this.addFilter(column, "=", value); }
  neq(column: string, value: unknown) { return this.addFilter(column, "<>", value); }
  gt(column: string, value: unknown) { return this.addFilter(column, ">", value); }
  gte(column: string, value: unknown) { return this.addFilter(column, ">=", value); }
  lt(column: string, value: unknown) { return this.addFilter(column, "<", value); }
  lte(column: string, value: unknown) { return this.addFilter(column, "<=", value); }
  like(column: string, value: string) { return this.addFilter(column, "LIKE", value); }
  is(column: string, value: null | boolean) { return this.addFilter(column, "IS", value); }
  in(column: string, values: unknown[]) { return this.addFilter(column, "IN", values); }
  contains(column: string, value: unknown) { return this.addFilter(column, "@>", value); }

  order(column: string, options?: { ascending?: boolean }) {
    this.ordering.push({ column, ascending: options?.ascending !== false });
    return this;
  }
  limit(rows: number) { this.maximumRows = rows; return this; }
  async single() { return this.readSingle(false); }
  async maybeSingle() { return this.readSingle(true); }

  then<TResult1 = AdminQueryResult, TResult2 = never>(
    onfulfilled?: ((value: AdminQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled ?? undefined, onrejected ?? undefined);
  }

  private addFilter(column: string, operator: AdminFilter["operator"], value: unknown) {
    this.filters.push({ column, operator, value });
    return this;
  }

  private async readSingle(allowEmpty: boolean): Promise<AdminQueryResult> {
    const result = await this.execute();
    if (result.error) return result;
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length === 0 && allowEmpty) return { ...result, data: null };
    if (rows.length !== 1) {
      return {
        data: null,
        error: { message: `Expected ${allowEmpty ? "at most" : "exactly"} one row; received ${rows.length}.` },
        count: result.count,
      };
    }
    return { ...result, data: rows[0] };
  }

  private execute() {
    return this.request("/v1/query", {
      runId: this.runId,
      table: this.table,
      mode: this.mode,
      selection: this.selection,
      returnSelection: this.returnSelection,
      filters: this.filters,
      ordering: this.ordering,
      maximumRows: this.maximumRows,
      values: this.values,
      conflictColumns: this.conflictColumns,
      exactCount: this.exactCount,
      headOnly: this.headOnly,
    });
  }
}

type Requester = (route: string, body?: unknown) => Promise<AdminQueryResult>;

export function validateTestingCoordinatorEnvironment(env: Environment): { url: string; token: string; runId: string } {
  assertNoTestingAdminCredentials(env);
  if (env.AI_ENABLED !== "false"
    || env.PHASE11_TESTING_COORDINATOR_ENABLED !== "true"
    || env.PHASE7_TEST_SUPABASE_URL !== TESTING_SUPABASE_URL) {
    throw new Error("The Testing coordinator requires an explicit Testing target and AI_ENABLED=false.");
  }
  const rawUrl = env.PHASE11_TESTING_COORDINATOR_URL ?? "";
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new Error("The Testing coordinator URL is invalid."); }
  if (url.protocol !== "http:"
    || url.hostname !== "127.0.0.1"
    || url.username !== ""
    || url.password !== ""
    || !url.port
    || (url.pathname !== "" && url.pathname !== "/")
    || url.search
    || url.hash) {
    throw new Error("The Testing coordinator must use a loopback-only HTTP endpoint.");
  }
  const token = env.PHASE11_TESTING_COORDINATOR_TOKEN ?? "";
  const runId = env.PHASE11_TESTING_RUN_ID ?? "";
  if (token.length < 32 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) {
    throw new Error("The Testing coordinator token or run ID is invalid.");
  }
  return { url: url.origin, token, runId };
}

function createCoordinatorAuth(auth: SupabaseClient["auth"], request: Requester): SupabaseClient["auth"] {
  return new Proxy(auth, {
    get(target, property, receiver) {
      if (property === "admin") {
        return new Proxy(target.admin, {
          get(adminTarget, adminProperty, adminReceiver) {
            if (adminProperty === "listUsers") {
              return async () => request("/v1/owners");
            }
            return Reflect.get(adminTarget, adminProperty, adminReceiver);
          },
        });
      }
      return Reflect.get(target, property, receiver);
    },
  });
}

export function createTestingCoordinatorClient(
  url: string,
  publishableKey: string,
  runtimeServiceRoleKey: string,
  env: Environment = process.env,
): SupabaseClient {
  const config = validateTestingCoordinatorEnvironment(env);
  if (url !== TESTING_SUPABASE_URL
    || !url.startsWith(`https://${TESTING_PROJECT_REF}.supabase.co`)
    || !publishableKey
    || !runtimeServiceRoleKey) {
    throw new Error("The E2E runtime client is not configured for the approved Testing project.");
  }
  const headers = { authorization: `Bearer ${config.token}`, "content-type": "application/json" };
  const request: Requester = async (route, body) => {
    try {
      const response = await fetch(new URL(route, config.url), {
        method: "POST",
        headers,
        body: JSON.stringify(body ?? { runId: config.runId }),
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json() as AdminQueryResult;
      if (!response.ok) return {
        data: null,
        error: result.error ?? { message: "Testing coordinator request failed." },
        count: null,
      };
      return result;
    } catch {
      return { data: null, error: { message: "Testing coordinator is unavailable." }, count: null };
    }
  };
  const runtimeClient = createClient(url, runtimeServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const publicClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return new Proxy(publicClient, {
    get(target, property, receiver) {
      if (property === "from") return (table: string) => new CoordinatorQuery(table, config.runId, request);
      if (property === "rpc") return runtimeClient.rpc.bind(runtimeClient);
      if (property === "auth") return createCoordinatorAuth(target.auth, request);
      return Reflect.get(target, property, receiver);
    },
  });
}
