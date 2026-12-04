import { createServer, type IncomingMessage, type Server } from "node:http";
import { timingSafeEqual } from "node:crypto";
import type { TestingRunManifest } from "./testing-admin-contract.ts";

const tables = new Set([
  "ai_cache", "ai_generation_jobs", "ai_provider_usage", "ai_quota_config", "ai_usage_logs",
  "assessment_attempt_answer_keys", "assessment_attempt_questions", "assessment_attempts",
  "assessment_essay_evaluations", "assessment_modes", "assessment_objective_scores",
  "assessment_responses", "assessment_summaries", "assessment_subject_summaries", "assessment_timers",
  "difficulty_preferences", "exam_blueprint_source_references", "exam_blueprint_subjects",
  "exam_blueprints", "exam_competencies", "exam_competency_source_references", "exam_source_references",
  "generated_question_answers", "generated_questions", "learning_events", "mastery_snapshots",
  "material_chunks", "material_sections", "materials", "mistake_review_history",
  "phase9_repetition_cycles", "profiles", "review_session_sources", "review_sessions",
  "review_session_tos_subjects", "smart_review_recommendations", "spaced_repetition_items",
  "study_plan_days", "study_plans", "subjects", "topics", "user_material_tos_mappings",
]);
const referenceTables = new Set([
  "assessment_modes", "exam_blueprint_source_references", "exam_blueprint_subjects",
  "exam_blueprints", "exam_competencies", "exam_competency_source_references", "exam_source_references",
]);
const insertTables = new Set(["ai_usage_logs", "user_material_tos_mappings"]);
const upsertTables = new Set(["difficulty_preferences", "smart_review_recommendations"]);
const maxBodyBytes = 64 * 1024;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AdminFilter = {
  column: string;
  operator: "=" | "<>" | ">" | ">=" | "<" | "<=" | "LIKE" | "IN" | "IS" | "@>";
  value: unknown;
};

export type AdminQuery = {
  runId: string;
  table: string;
  mode: "select" | "insert" | "update" | "delete" | "upsert";
  selection: string;
  returnSelection: string | null;
  filters: AdminFilter[];
  ordering: Array<{ column: string; ascending: boolean }>;
  maximumRows: number | null;
  values: Record<string, unknown> | Record<string, unknown>[] | null;
  conflictColumns: string[];
  exactCount: boolean;
  headOnly: boolean;
};

export type AdminQueryResult = {
  data: Record<string, unknown>[] | Record<string, unknown> | null;
  error: { message: string } | null;
  count: number | null;
};

export type CoordinatorDependencies = {
  manifest: TestingRunManifest;
  token: string;
  saveManifest: (manifest: TestingRunManifest) => Promise<void>;
  query: (query: AdminQuery) => Promise<AdminQueryResult> | AdminQueryResult;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, names: string[]): boolean {
  return Object.keys(value).every((key) => names.includes(key));
}

function assertQuery(value: unknown, manifest: TestingRunManifest): asserts value is AdminQuery {
  if (!isRecord(value)
    || !onlyKeys(value, [
      "runId", "table", "mode", "selection", "returnSelection", "filters",
      "ordering", "maximumRows", "values", "conflictColumns", "exactCount", "headOnly",
    ])
    || value.runId !== manifest.runId
    || typeof value.table !== "string" || !tables.has(value.table)
    || !["select", "insert", "update", "delete", "upsert"].includes(String(value.mode))
    || typeof value.selection !== "string"
    || !(value.returnSelection === null || typeof value.returnSelection === "string")
    || !Array.isArray(value.filters) || value.filters.length > 32
    || !Array.isArray(value.ordering) || value.ordering.length > 8
    || !(value.maximumRows === null
      || (typeof value.maximumRows === "number"
        && Number.isInteger(value.maximumRows)
        && value.maximumRows >= 0
        && value.maximumRows <= 1000))
    || !(value.values === null || isRecord(value.values) || Array.isArray(value.values))
    || !Array.isArray(value.conflictColumns) || value.conflictColumns.length > 8
    || typeof value.exactCount !== "boolean" || typeof value.headOnly !== "boolean") {
    throw new Error("The coordinator rejected an invalid or out-of-run query descriptor.");
  }
  if (value.mode !== "select" && referenceTables.has(value.table)) {
    throw new Error("Reference tables are read-only through the test coordinator.");
  }
  if (value.table === "profiles" && value.mode !== "select") {
    throw new Error("Profile writes are not supported by the test coordinator.");
  }
  if (value.mode === "insert" && !insertTables.has(value.table)) {
    throw new Error("Fixture creation for this table must use the authenticated application workflow.");
  }
  if (value.mode === "update" && value.table !== "ai_quota_config") {
    throw new Error("Owner data updates must use the authenticated application workflow.");
  }
  if (value.mode === "upsert" && !upsertTables.has(value.table)) {
    throw new Error("Only restoration of run-owned adaptive-learning snapshots may use upsert.");
  }
  if (value.table === "ai_quota_config" && value.mode !== "select" && value.mode !== "update") {
    throw new Error("Quota administration is limited to compare-before-update operations.");
  }
  if (value.mode === "delete" || value.mode === "update") {
    if (value.filters.length === 0) throw new Error("Unfiltered administrative mutation is not permitted.");
  }
  if (value.mode !== "select" && !value.values) {
    throw new Error("The coordinator requires mutation values.");
  }
  for (const filter of value.filters) {
    if (!isRecord(filter)
      || !onlyKeys(filter, ["column", "operator", "value"])
      || typeof filter.column !== "string" || !/^[a-z_][a-z0-9_]*$/i.test(filter.column)
      || !["=", "<>", ">", ">=", "<", "<=", "LIKE", "IN", "IS", "@>"].includes(String(filter.operator))) {
      throw new Error("The coordinator rejected an invalid filter.");
    }
  }
  for (const order of value.ordering) {
    if (!isRecord(order) || !onlyKeys(order, ["column", "ascending"])
      || typeof order.column !== "string" || !/^[a-z_][a-z0-9_]*$/i.test(order.column)
      || typeof order.ascending !== "boolean") {
      throw new Error("The coordinator rejected an invalid ordering clause.");
    }
  }
  const owners = manifest.owners.map((owner) => owner.id);
  if (manifest.state !== "prepared" || owners.some((id) => !id || !uuidPattern.test(id))) {
    throw new Error("The coordinator requires a prepared manifest with two synthetic owners.");
  }
  if (value.table === "ai_quota_config") {
    if (!value.filters.some((filter) => filter.column === "id" && filter.operator === "=" && filter.value === true)) {
      throw new Error("Quota access is limited to the single global configuration row.");
    }
    if (value.mode === "update") {
      const updates = Array.isArray(value.values) ? value.values[0] : value.values;
      if (!isRecord(updates) || Object.keys(updates).some((key) =>
        !["app_limit", "user_limit", "window_minutes", "reservation_timeout_minutes"].includes(key))
        || Object.values(updates).some((number) => !Number.isSafeInteger(number) || Number(number) < 1 || Number(number) > 1_000_000)) {
        throw new Error("Quota updates contain unsupported fields or values.");
      }
    }
  }
}

function send(response: import("node:http").ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += data.length;
    if (bytes > maxBodyBytes) throw new Error("Coordinator request exceeds the size limit.");
    chunks.push(data);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new Error("Coordinator request is not valid JSON.");
  }
}

function hasToken(request: IncomingMessage, token: string): boolean {
  const authorization = request.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return false;
  const provided = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(token);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function identifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error("The coordinator rejected an invalid column name.");
  return `"${value}"`;
}

function literal(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function sqlValue(value: unknown, type = ""): string {
  if (value === null) return "NULL";
  if (value === undefined) return "DEFAULT";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("The coordinator rejected a non-finite numeric value.");
    return String(value);
  }
  if (Array.isArray(value)) {
    if (type.endsWith("[]")) {
      const elementType = type.slice(0, -2);
      if (!/^[a-z_][a-z0-9_ ]*$/i.test(elementType)) throw new Error("The coordinator rejected an unsupported array type.");
      return `ARRAY[${value.map((item) => sqlValue(item, elementType)).join(", ")}]::${type}`;
    }
    if (type === "json" || type === "jsonb") return `${literal(JSON.stringify(value))}::${type}`;
    throw new Error("The coordinator rejected an array without a validated database array type.");
  }
  if (typeof value === "object") {
    if (type !== "json" && type !== "jsonb") {
      throw new Error("The coordinator rejected an object for a non-JSON column.");
    }
    return `${literal(JSON.stringify(value))}::${type}`;
  }
  if (typeof value === "string") return literal(value);
  throw new Error("The coordinator rejected an unsupported SQL value.");
}

function valuesForOwner(row: Record<string, unknown>, manifest: TestingRunManifest): boolean {
  return manifest.owners.some((owner) => owner.id === row.owner_id);
}

function ownerScope(table: string, manifest: TestingRunManifest): string | null {
  const ownerIds = manifest.owners.map((owner) => `${literal(owner.id!)}::uuid`).join(", ");
  if (referenceTables.has(table)) return null;
  if (table === "assessment_modes") return null;
  if (table === "profiles") return `"id" = any(array[${ownerIds}]::uuid[])`;
  if (table === "review_session_tos_subjects") {
    return `exists (select 1 from public.review_sessions scoped_sessions ` +
      `where scoped_sessions.id = "review_session_id" ` +
      `and scoped_sessions.owner_id = any(array[${ownerIds}]::uuid[]))`;
  }
  if (table === "ai_quota_config") return `"id" = TRUE`;
  return `"owner_id" = any(array[${ownerIds}]::uuid[])`;
}

async function columnType(
  table: string,
  column: string,
  runSql: (sql: string) => Promise<string> | string,
): Promise<string> {
  const result = await runSql(
    `select pg_catalog.format_type(a.atttypid, a.atttypmod) ` +
    `from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid ` +
    `where c.relnamespace = 'public'::regnamespace and c.relname = ${literal(table)} ` +
    `and a.attname = ${literal(column)} and a.attnum > 0 and not a.attisdropped;`,
  );
  if (!result) throw new Error("The coordinator could not validate a requested column.");
  return result;
}

async function queryFilter(
  table: string,
  filter: AdminFilter,
  runSql: (sql: string) => Promise<string> | string,
): Promise<string> {
  const column = identifier(filter.column);
  if (filter.operator === "IS") {
    if (filter.value !== null && typeof filter.value !== "boolean") throw new Error("Invalid IS filter value.");
    return `${column} IS ${filter.value === null ? "NULL" : filter.value ? "TRUE" : "FALSE"}`;
  }
  if (filter.operator === "IN") {
    if (!Array.isArray(filter.value) || filter.value.length > 500) throw new Error("Invalid IN filter values.");
    if (!filter.value.length) return "FALSE";
    return `${column} IN (${filter.value.map((value) => sqlValue(value)).join(", ")})`;
  }
  if (filter.operator === "@>") {
    const type = await columnType(table, filter.column, runSql);
    return `${column} @> ${sqlValue(filter.value, type)}`;
  }
  if (filter.value === null && filter.operator === "=") return `${column} IS NULL`;
  if (filter.value === null && filter.operator === "<>") return `${column} IS NOT NULL`;
  return `${column} ${filter.operator} ${sqlValue(filter.value)}`;
}

function projection(selection: string): string {
  if (selection.trim() === "*") return "*";
  const columns = selection.split(",").map((column) => column.trim());
  if (!columns.length || columns.length > 64) throw new Error("Invalid coordinator column projection.");
  return columns.map(identifier).join(", ");
}

async function mutationSql(
  query: AdminQuery,
  table: string,
  where: string,
  manifest: TestingRunManifest,
  runSql: (sql: string) => Promise<string> | string,
): Promise<string> {
  if (query.mode === "delete") return `delete from ${table}${where}`;
  if (!query.values) throw new Error("The coordinator received a mutation without values.");
  const rows = Array.isArray(query.values) ? query.values : [query.values];
  if (rows.length === 0 || rows.length > 100) throw new Error("The coordinator rejected an empty or oversized mutation.");
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  if (!columns.length || columns.length > 64) throw new Error("The coordinator rejected an invalid mutation shape.");
  for (const column of columns) identifier(column);
  const types = new Map<string, string>();
  for (const column of columns) types.set(column, await columnType(query.table, column, runSql));
  const columnSql = columns.map(identifier).join(", ");
  if (query.mode === "update") {
    if (columns.some((column) => column === "id" || column === "owner_id")) {
      throw new Error("Owner identities and primary keys cannot be modified.");
    }
    const assignments = columns.map((column) =>
      `${identifier(column)} = ${sqlValue(rows[0]![column], types.get(column))}`).join(", ");
    return `update ${table} set ${assignments}${where}`;
  }
  const insertRows = rows.map((row) =>
    `(${columns.map((column) => sqlValue(row[column], types.get(column))).join(", ")})`).join(", ");
  if (query.mode !== "upsert") return `insert into ${table} (${columnSql}) values ${insertRows}`;
  if (!query.conflictColumns.length) throw new Error("The coordinator requires an explicit upsert conflict key.");
  const conflicts = query.conflictColumns.map(identifier);
  const updates = columns.filter((column) => !query.conflictColumns.includes(column)
    && column !== "owner_id" && column !== "id");
  const ownerIds = manifest.owners.map((owner) => `${literal(owner.id!)}::uuid`).join(", ");
  const upsertScope = query.table === "review_session_tos_subjects"
    ? `exists (select 1 from public.review_sessions scoped_sessions ` +
      `where scoped_sessions.id = public.${identifier(query.table)}."review_session_id" ` +
      `and scoped_sessions.owner_id = any(array[${ownerIds}]::uuid[]))`
    : `public.${identifier(query.table)}."owner_id" = any(array[${ownerIds}]::uuid[])`;
  const action = updates.length
    ? `do update set ${updates.map((column) => `${identifier(column)} = EXCLUDED.${identifier(column)}`).join(", ")} where ${upsertScope}`
    : "do nothing";
  return `insert into ${table} (${columnSql}) values ${insertRows} on conflict (${conflicts.join(", ")}) ${action}`;
}

export async function executeTestingAdminQuery(
  query: AdminQuery,
  manifest: TestingRunManifest,
  runSql: (sql: string) => Promise<string> | string,
  saveManifest: (manifest: TestingRunManifest) => Promise<void>,
): Promise<AdminQueryResult> {
  try {
    const table = `public.${identifier(query.table)}`;
    const scope = ownerScope(query.table, manifest);
    const conditions = await Promise.all(query.filters.map((filter) => queryFilter(query.table, filter, runSql)));
    if (scope) conditions.push(scope);
    const where = conditions.length ? ` where ${conditions.join(" and ")}` : "";
    if (query.mode === "select") {
      if (query.exactCount && query.headOnly) {
        const count = await runSql(`select count(*) from ${table}${where};`);
        return { data: null, error: null, count: Number(count) };
      }
      const selected = projection(query.selection);
      const order = query.ordering.length
        ? ` order by ${query.ordering.map(({ column, ascending }) => `${identifier(column)} ${ascending ? "ASC" : "DESC"}`).join(", ")}`
        : "";
      const limit = query.maximumRows === null ? "" : ` limit ${query.maximumRows}`;
      const rows = await runSql(
        `select coalesce(pg_catalog.json_agg(pg_catalog.to_jsonb(result))::text, '[]') ` +
        `from (select ${selected} from ${table}${where}${order}${limit}) result;`,
      );
      return { data: JSON.parse(rows || "[]") as Record<string, unknown>[], error: null, count: query.exactCount ? JSON.parse(rows || "[]").length : null };
    }
    if (query.mode === "insert" || query.mode === "upsert") {
      if (referenceTables.has(query.table) || query.table === "profiles" || query.table === "ai_quota_config") {
        throw new Error("The requested table is not writable through this coordinator.");
      }
      const rows = Array.isArray(query.values) ? query.values : query.values ? [query.values] : [];
      if (query.table === "review_session_tos_subjects") {
        const ownerIds = manifest.owners.map((owner) => `${literal(owner.id!)}::uuid`).join(", ");
        for (const row of rows) {
          if (typeof row.review_session_id !== "string" || !uuidPattern.test(row.review_session_id)) {
            throw new Error("A TOS subject must reference a run-owned review session.");
          }
          const exists = await runSql(
            `select exists(select 1 from public.review_sessions where id = ${literal(row.review_session_id)}::uuid ` +
            `and owner_id = any(array[${ownerIds}]::uuid[]));`,
          );
          if (exists !== "t") throw new Error("A TOS subject must reference a run-owned review session.");
        }
      } else if (rows.some((row) => !valuesForOwner(row, manifest))) {
        throw new Error("The coordinator rejected an insert outside the synthetic owner scope.");
      }
    }
    if (query.table === "ai_quota_config" && query.mode === "update") {
      const current = manifest.quotaCurrent;
      const baselineFilters = [
        `"app_limit" = ${current.app_limit}`,
        `"user_limit" = ${current.user_limit}`,
        `"window_minutes" = ${current.window_minutes}`,
        `"reservation_timeout_minutes" = ${current.reservation_timeout_minutes}`,
        `"updated_at" = ${literal(current.updated_at)}::timestamptz`,
      ];
      conditions.push(...baselineFilters);
      const guardedWhere = conditions.length ? ` where ${conditions.join(" and ")}` : "";
      const affected = await mutationSql(query, table, guardedWhere, manifest, runSql);
      const output = await runSql(
        `with phase11_affected as (${affected} returning id, app_limit, user_limit, ` +
        `window_minutes, reservation_timeout_minutes, updated_at) ` +
        `select coalesce(pg_catalog.json_agg(pg_catalog.to_jsonb(phase11_affected))::text, '[]') from phase11_affected;`,
      );
      const rows = JSON.parse(output || "[]") as Record<string, unknown>[];
      if (rows.length !== 1) throw new Error("Quota changed outside the run manifest or the row was not updated.");
      const updated = rows[0]!;
      manifest.quotaCurrent = {
        id: true,
        app_limit: Number(updated.app_limit),
        user_limit: Number(updated.user_limit),
        window_minutes: Number(updated.window_minutes),
        reservation_timeout_minutes: Number(updated.reservation_timeout_minutes),
        updated_at: String(updated.updated_at),
      };
      await saveManifest(manifest);
      if (query.returnSelection === null) return { data: null, error: null, count: null };
      const selected = projection(query.returnSelection);
      const filtered = selected === "*" ? updated : Object.fromEntries(
        query.returnSelection.split(",").map((column) => column.trim()).map((column) => [column, updated[column]]),
      );
      return { data: [filtered], error: null, count: 1 };
    }
    const guardedWhere = conditions.length ? ` where ${conditions.join(" and ")}` : "";
    const affected = await mutationSql(query, table, guardedWhere, manifest, runSql);
    if (query.returnSelection === null) {
      await runSql(`${affected};`);
      return { data: null, error: null, count: null };
    }
    const returning = projection(query.returnSelection);
    const output = await runSql(
      `with phase11_affected as (${affected} returning ${returning}) ` +
      `select coalesce(pg_catalog.json_agg(pg_catalog.to_jsonb(phase11_affected))::text, '[]') from phase11_affected;`,
    );
    const data = JSON.parse(output || "[]") as Record<string, unknown>[];
    return { data, error: null, count: data.length };
  } catch {
    return { data: null, error: { message: "The coordinator rejected the query or the database operation failed." }, count: null };
  }
}

export function createTestingAdminCoordinator(dependencies: CoordinatorDependencies): Server {
  if (dependencies.token.length < 32 || dependencies.manifest.state !== "prepared") {
    throw new Error("Coordinator startup requires a prepared run and an ephemeral token.");
  }
  return createServer(async (request, response) => {
    if (request.method !== "POST" || !hasToken(request, dependencies.token)) {
      send(response, 401, { error: "Unauthorized coordinator request." });
      return;
    }
    try {
      if (request.url === "/v1/owners") {
        const body = await readJson(request);
        if (!isRecord(body) || !onlyKeys(body, ["runId"]) || body.runId !== dependencies.manifest.runId) {
          throw new Error("Owner lookup must match the prepared run.");
        }
        const users = dependencies.manifest.owners.map(({ id, email }) => ({ id, email }));
        send(response, 200, { data: { users }, error: null });
        return;
      }
      if (request.url !== "/v1/query") {
        send(response, 404, { error: "Unknown coordinator operation." });
        return;
      }
      const body = await readJson(request);
      assertQuery(body, dependencies.manifest);
      send(response, 200, await dependencies.query(body));
    } catch (error) {
      const message = error instanceof Error ? error.message : "The coordinator rejected the request.";
      send(response, 400, { data: null, error: { message }, count: null });
    }
  });
}

export function validateCoordinatorQuery(value: unknown, manifest: TestingRunManifest): void {
  assertQuery(value, manifest);
}
