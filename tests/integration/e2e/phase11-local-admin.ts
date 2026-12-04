import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createTestingCoordinatorClient } from "./phase11-testing-coordinator-client";

const localContainer = "supabase_db_crimprep-p11-20880fed9979";
const localProject = "crimprep-p11-20880fed9979";
const localApiUrl = "http://127.0.0.1:56001";
const allowedTables = new Set([
  "ai_cache",
  "ai_generation_jobs",
  "ai_provider_usage",
  "ai_quota_config",
  "ai_usage_logs",
  "assessment_attempt_answer_keys",
  "assessment_attempt_questions",
  "assessment_attempts",
  "assessment_essay_evaluations",
  "assessment_modes",
  "assessment_objective_scores",
  "assessment_responses",
  "assessment_summaries",
  "assessment_subject_summaries",
  "assessment_timers",
  "difficulty_preferences",
  "exam_blueprint_source_references",
  "exam_blueprint_subjects",
  "exam_blueprints",
  "exam_competencies",
  "exam_competency_source_references",
  "exam_source_references",
  "generated_question_answers",
  "generated_questions",
  "learning_events",
  "mastery_snapshots",
  "material_chunks",
  "material_sections",
  "materials",
  "mistake_review_history",
  "phase9_repetition_cycles",
  "profiles",
  "review_session_sources",
  "review_sessions",
  "review_session_tos_subjects",
  "smart_review_recommendations",
  "spaced_repetition_items",
  "study_plan_days",
  "study_plans",
  "subjects",
  "topics",
  "user_material_tos_mappings",
]);

type Filter = {
  column: string;
  operator: "=" | "<>" | ">" | ">=" | "<" | "<=" | "LIKE" | "IN" | "IS" | "@>";
  value: unknown;
};

type LocalQueryResult = {
  data: Record<string, unknown>[] | Record<string, unknown> | null;
  error: { message: string } | null;
  count: number | null;
};

type QueryMode = "select" | "insert" | "update" | "delete" | "upsert";

let targetVerified = false;
const columnTypes = new Map<string, string>();

function runDocker(args: string[]): string {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      timeout: 30_000,
    }).trim();
  } catch (error) {
    const stderr = typeof error === "object" && error !== null && "stderr" in error
      ? error.stderr
      : undefined;
    const message = Buffer.isBuffer(stderr)
      ? stderr.toString("utf8").split(/\r?\n/).find((line) => line.startsWith("ERROR:")) ?? ""
      : "";
    throw new Error(message || "The local administrative PostgreSQL command failed.");
  }
}

function verifyLocalTarget() {
  if (targetVerified) return;
  if (process.env.PHASE11_LOCAL_E2E_ENABLED !== "true" || process.env.AI_ENABLED !== "false") {
    throw new Error("Local test administration requires the explicit Phase 11 gate and AI_ENABLED=false.");
  }
  if (process.env.PHASE11_LOCAL_SUPABASE_URL !== localApiUrl) {
    throw new Error("Local test administration is restricted to the disposable Phase 11 API endpoint.");
  }
  const context = runDocker(["context", "show"]);
  const endpoint = runDocker(["context", "inspect", context, "--format", "{{.Endpoints.docker.Host}}"]);
  const engine = runDocker(["info", "--format", "{{.OperatingSystem}}|{{.Name}}|{{.OSType}}"]);
  const target = runDocker([
    "inspect",
    "--format",
    "{{.Name}}|{{.State.Health.Status}}|{{index .Config.Labels \"com.supabase.cli.project\"}}",
    localContainer,
  ]);
  if (
    context !== "desktop-linux"
    || endpoint !== "npipe:////./pipe/dockerDesktopLinuxEngine"
    || engine !== "Docker Desktop|docker-desktop|linux"
    || target !== `/${localContainer}|healthy|${localProject}`
  ) {
    throw new Error("Local test administration could not verify the exact healthy Docker Desktop database.");
  }
  targetVerified = true;
}

function runLocalSql(sql: string): string {
  verifyLocalTarget();
  return runDocker([
    "exec",
    "-i",
    localContainer,
    "psql",
    "-X",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-A",
    "-t",
    "-q",
    "-c",
    sql,
  ]);
}

function quoteIdentifier(identifier: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(identifier)) {
    throw new Error("Local test administration rejected an invalid SQL identifier.");
  }
  return `"${identifier.replace(/"/g, '""')}"`;
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function getColumnType(table: string, column: string): string {
  const cacheKey = `${table}.${column}`;
  const cached = columnTypes.get(cacheKey);
  if (cached) return cached;

  const output = runLocalSql(
    `select pg_catalog.format_type(a.atttypid, a.atttypmod) ` +
    `from pg_catalog.pg_attribute a ` +
    `join pg_catalog.pg_class c on c.oid = a.attrelid ` +
    `join pg_catalog.pg_namespace n on n.oid = c.relnamespace ` +
    `where n.nspname = 'public' and c.relname = ${quoteLiteral(table)} ` +
    `and a.attname = ${quoteLiteral(column)} and a.attnum > 0 and not a.attisdropped;`,
  );
  if (!output) throw new Error(`The local admin column ${table}.${column} was not found.`);
  columnTypes.set(cacheKey, output);
  return output;
}

function sqlValue(value: unknown, type?: string): string {
  if (value === null) return "NULL";
  if (value === undefined) return "DEFAULT";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Local test administration rejected a non-finite number.");
    return String(value);
  }
  if (Array.isArray(value)) {
    if (type === "json" || type === "jsonb") {
      return `${quoteLiteral(JSON.stringify(value))}::${type}`;
    }
    if (type?.endsWith("[]")) {
      const elementType = type.slice(0, -2);
      if (!/^[a-z_][a-z0-9_ ]*$/i.test(elementType)) {
        throw new Error("Local test administration rejected an unsupported PostgreSQL array type.");
      }
      const values = value.map((item) => sqlValue(item, elementType));
      return `ARRAY[${values.join(", ")}]::${type}`;
    }
    throw new Error("Local test administration requires a verified database type for array values.");
  }
  if (typeof value === "object") {
    if (type !== "json" && type !== "jsonb") {
      throw new Error("Local test administration rejected an untyped object value.");
    }
    return `${quoteLiteral(JSON.stringify(value))}::${type}`;
  }
  if (typeof value === "string") return quoteLiteral(value);
  throw new Error("Local test administration rejected an unsupported SQL value.");
}

function getRows(sql: string): Record<string, unknown>[] {
  const output = runLocalSql(
    `select coalesce(pg_catalog.json_agg(pg_catalog.to_jsonb(result))::text, '[]') ` +
    `from (${sql}) as result;`,
  );
  const parsed: unknown = JSON.parse(output || "[]");
  if (!Array.isArray(parsed)) throw new Error("The local admin query returned an invalid row set.");
  return parsed as Record<string, unknown>[];
}

class LocalAdminQuery {
  private mode: QueryMode = "select";
  private selection = "*";
  private returnSelection: string | null = null;
  private filters: Filter[] = [];
  private ordering: Array<{ column: string; ascending: boolean }> = [];
  private maximumRows: number | null = null;
  private values: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private conflictColumns: string[] = [];
  private exactCount = false;
  private headOnly = false;

  constructor(private readonly table: string) {
    if (!allowedTables.has(table)) {
      throw new Error(`Local test administration does not allow access to ${table}.`);
    }
  }

  select(columns = "*", options?: { count?: string; head?: boolean }) {
    this.selection = this.project(columns);
    if (this.mode === "select") {
      this.exactCount = options?.count === "exact";
      this.headOnly = options?.head === true;
    } else {
      this.returnSelection = this.selection;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.values = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.mode = "update";
    this.values = values;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  upsert(values: Record<string, unknown> | Record<string, unknown>[], options?: { onConflict?: string }) {
    this.mode = "upsert";
    this.values = values;
    this.conflictColumns = (options?.onConflict ?? "").split(",").filter(Boolean).map(quoteIdentifier);
    if (this.conflictColumns.length === 0) {
      throw new Error("Local test administration requires an explicit upsert conflict key.");
    }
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

  contains(column: string, value: unknown) {
    return this.addFilter(column, "@>", value);
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.ordering.push({ column, ascending: options?.ascending !== false });
    return this;
  }

  limit(rows: number) {
    if (!Number.isInteger(rows) || rows < 0) throw new Error("Local test administration rejected an invalid row limit.");
    this.maximumRows = rows;
    return this;
  }

  async single(): Promise<LocalQueryResult> {
    return this.readSingle(false);
  }

  async maybeSingle(): Promise<LocalQueryResult> {
    return this.readSingle(true);
  }

  then<TResult1 = LocalQueryResult, TResult2 = never>(
    onfulfilled?: ((value: LocalQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled ?? undefined, onrejected ?? undefined);
  }

  private addFilter(column: string, operator: Filter["operator"], value: unknown) {
    this.filters.push({ column, operator, value });
    return this;
  }

  private project(columns: string): string {
    if (columns.trim() === "*") return "*";
    return columns.split(",").map((column) => quoteIdentifier(column.trim())).join(", ");
  }

  private whereClause(): string {
    if (this.filters.length === 0) return "";
    return ` where ${this.filters.map((filter) => {
      const column = quoteIdentifier(filter.column);
      if (filter.operator === "IS") {
        return `${column} IS ${filter.value === null ? "NULL" : filter.value ? "TRUE" : "FALSE"}`;
      }
      if (filter.operator === "IN") {
        if (!Array.isArray(filter.value)) throw new Error("Local test administration requires an array for IN.");
        if (filter.value.length === 0) return "FALSE";
        return `${column} IN (${filter.value.map((value) => sqlValue(value)).join(", ")})`;
      }
      if (filter.operator === "@>") {
        const type = getColumnType(this.table, filter.column);
        return `${column} @> ${sqlValue(filter.value, type)}`;
      }
      if (filter.value === null && filter.operator === "=") return `${column} IS NULL`;
      if (filter.value === null && filter.operator === "<>") return `${column} IS NOT NULL`;
      return `${column} ${filter.operator} ${sqlValue(filter.value)}`;
    }).join(" and ")}`;
  }

  private async readSingle(allowEmpty: boolean): Promise<LocalQueryResult> {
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

  private async execute(): Promise<LocalQueryResult> {
    try {
      const table = `public.${quoteIdentifier(this.table)}`;
      const where = this.whereClause();
      if (this.mode === "select") {
        if (this.exactCount && this.headOnly) {
          const count = runLocalSql(`select count(*) from ${table}${where};`);
          return { data: null, error: null, count: Number(count) };
        }
        const order = this.ordering.length
          ? ` order by ${this.ordering.map(({ column, ascending }) =>
            `${quoteIdentifier(column)} ${ascending ? "ASC" : "DESC"}`).join(", ")}`
          : "";
        const limit = this.maximumRows === null ? "" : ` limit ${this.maximumRows}`;
        const rows = getRows(`select ${this.selection} from ${table}${where}${order}${limit}`);
        return { data: rows, error: null, count: this.exactCount ? rows.length : null };
      }

      const affected = this.mutationSql(table, where);
      const returnColumns = this.returnSelection ?? "1";
      const output = runLocalSql(
        `with phase11_affected as (${affected} returning ${returnColumns}) ` +
        `select coalesce(pg_catalog.json_agg(pg_catalog.to_jsonb(phase11_affected))::text, '[]') ` +
        `from phase11_affected;`,
      );
      if (this.returnSelection === null) return { data: null, error: null, count: null };
      const parsed: unknown = JSON.parse(output || "[]");
      if (!Array.isArray(parsed)) throw new Error("The local admin mutation returned an invalid row set.");
      return { data: parsed as Record<string, unknown>[], error: null, count: parsed.length };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown local PostgreSQL error.";
      return { data: null, error: { message }, count: null };
    }
  }

  private mutationSql(table: string, where: string): string {
    if (this.mode === "delete") {
      if (this.filters.length === 0) throw new Error("Local test administration rejected an unfiltered delete.");
      return `delete from ${table}${where}`;
    }
    if (!this.values) throw new Error("Local test administration received a mutation without values.");
    const rows = Array.isArray(this.values) ? this.values : [this.values];
    if (rows.length === 0) throw new Error("Local test administration rejected an empty mutation.");
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    if (columns.length === 0) throw new Error("Local test administration rejected a mutation without columns.");
    const columnSql = columns.map(quoteIdentifier).join(", ");

    if (this.mode === "update") {
      if (this.filters.length === 0) throw new Error("Local test administration rejected an unfiltered update.");
      const assignments = columns.map((column) =>
        `${quoteIdentifier(column)} = ${sqlValue(rows[0][column], getColumnType(this.table, column))}`).join(", ");
      return `update ${table} set ${assignments}${where}`;
    }

    const valuesSql = rows.map((row) =>
      `(${columns.map((column) => sqlValue(row[column], getColumnType(this.table, column))).join(", ")})`).join(", ");
    const conflict = this.mode === "upsert"
      ? ` on conflict (${this.conflictColumns.join(", ")}) `
      : "";
    const updateColumns = columns.filter((column) => !this.conflictColumns.includes(quoteIdentifier(column)));
    const conflictAction = this.mode !== "upsert"
      ? ""
      : updateColumns.length
        ? `do update set ${updateColumns.map((column) =>
          `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`).join(", ")}`
        : "do nothing";
    return `insert into ${table} (${columnSql}) values ${valuesSql}${conflict}${conflictAction}`;
  }
}

function listLocalTestUsers() {
  const emails = [process.env.PHASE7_OWNER_A_EMAIL, process.env.PHASE7_OWNER_B_EMAIL].filter(Boolean);
  if (emails.length !== 2) throw new Error("Local E2E requires two unique synthetic owner accounts.");
  const rows = getRows(
    `select id, email from auth.users where email in (${emails.map((email) => sqlValue(email)).join(", ")})`,
  );
  return { data: { users: rows }, error: null };
}

export function assertLocalE2ETarget() {
  const migrationCount = runLocalSql("select count(*) from supabase_migrations.schema_migrations;");
  const rlsCount = runLocalSql(
    "select count(*) from pg_catalog.pg_class c " +
    "join pg_catalog.pg_namespace n on n.oid = c.relnamespace " +
    "where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity;",
  );
  if (migrationCount !== "14" || rlsCount !== "42") {
    throw new Error("The disposable local database is not at the verified 14-migration, 42-table baseline.");
  }
  const grants = runLocalSql(
    "select pg_catalog.has_table_privilege('service_role', 'public.materials', 'SELECT') || ':' || " +
    "pg_catalog.has_table_privilege('service_role', 'public.ai_quota_config', 'UPDATE') || ':' || " +
    "pg_catalog.has_function_privilege('service_role', 'public.reserve_ai_quota(uuid,uuid)', 'EXECUTE');",
  );
  if (grants !== "false:false:true") {
    throw new Error("The reviewed service-role permissions are not visible on the independent local database connection.");
  }
}

export function getLocalQuotaSnapshot() {
  const output = runLocalSql(
    "select pg_catalog.json_build_object(" +
    "'app_limit', app_limit, 'user_limit', user_limit, " +
    "'window_minutes', window_minutes, " +
    "'reservation_timeout_minutes', reservation_timeout_minutes)::text " +
    "from public.ai_quota_config where id = true;",
  );
  const value: unknown = JSON.parse(output);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("The local AI quota baseline could not be captured.");
  }
  const quota = value as Record<string, unknown>;
  const fields = ["app_limit", "user_limit", "window_minutes", "reservation_timeout_minutes"] as const;
  for (const field of fields) {
    if (typeof quota[field] !== "number" || !Number.isSafeInteger(quota[field])) {
      throw new Error("The local AI quota baseline has an invalid value.");
    }
  }
  return quota as {
    app_limit: number;
    user_limit: number;
    window_minutes: number;
    reservation_timeout_minutes: number;
  };
}

export function restoreLocalQuotaSnapshot(quota: {
  app_limit: number;
  user_limit: number;
  window_minutes: number;
  reservation_timeout_minutes: number;
}) {
  const values = [quota.app_limit, quota.user_limit, quota.window_minutes, quota.reservation_timeout_minutes];
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new Error("Refusing to restore invalid local quota values.");
  }
  runLocalSql(
    "update public.ai_quota_config set " +
    `app_limit = ${quota.app_limit}, user_limit = ${quota.user_limit}, ` +
    `window_minutes = ${quota.window_minutes}, ` +
    `reservation_timeout_minutes = ${quota.reservation_timeout_minutes} ` +
    "where id = true;",
  );
}

export function getLocalStoragePaths(ownerId: string): string[] {
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error("Refusing an invalid synthetic owner ID.");
  return getRows(
    `select name from storage.objects where bucket_id = 'review-materials' ` +
    `and owner_id = ${quoteLiteral(ownerId)}`,
  ).map((row) => {
    if (typeof row.name !== "string") throw new Error("The local storage path query returned an invalid row.");
    return row.name;
  });
}

export function deleteLocalSyntheticOwner(ownerId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error("Refusing to delete an invalid synthetic owner ID.");
  runLocalSql(`delete from auth.users where id = ${quoteLiteral(ownerId)}::uuid;`);
}

export function assertLocalOwnerCleanup(ownerIds: string[], emails: string[]) {
  if (ownerIds.some((ownerId) => !/^[0-9a-f-]{36}$/i.test(ownerId))) {
    throw new Error("Local cleanup verification received an invalid synthetic owner ID.");
  }
  if (emails.some((email) => !/^phase11-[a-f0-9-]+-owner-[ab]@example\.test$/i.test(email))) {
    throw new Error("Local cleanup verification only accepts this run's synthetic email aliases.");
  }
  const ids = ownerIds.map((ownerId) => `${quoteLiteral(ownerId)}::uuid`).join(", ");
  const emailList = emails.map(quoteLiteral).join(", ");
  const storageOwnerIds = ownerIds.map(quoteLiteral).join(", ");
  const output = runLocalSql(`
    do $phase11_local_cleanup$
    declare
      target_ids uuid[] := array[${ids}];
      row_count bigint;
      relation record;
    begin
      if exists (select 1 from auth.users where id = any(target_ids) or email in (${emailList})) then
        raise exception 'Synthetic local auth users remain after cleanup';
      end if;
      if exists (
        select 1 from storage.objects
        where bucket_id = 'review-materials' and owner_id = any(array[${storageOwnerIds}])
      ) then
        raise exception 'Synthetic local Storage objects remain after cleanup';
      end if;
      for relation in
        select c.relname
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        join pg_catalog.pg_attribute a on a.attrelid = c.oid
        where n.nspname = 'public' and c.relkind in ('r', 'p')
          and a.attname = 'owner_id' and a.attnum > 0 and not a.attisdropped
      loop
        execute pg_catalog.format('select count(*) from public.%I where owner_id = any($1)', relation.relname)
        into row_count using target_ids;
        if row_count <> 0 then
          raise exception 'Synthetic owner rows remain in public.%', relation.relname;
        end if;
      end loop;
    end
    $phase11_local_cleanup$;
  `);
  if (output) throw new Error("Unexpected output from local cleanup verification.");
}

function localAuthProxy(auth: SupabaseClient["auth"]): SupabaseClient["auth"] {
  return new Proxy(auth, {
    get(target, property, receiver) {
      if (property === "admin") {
        return new Proxy(target.admin, {
          get(adminTarget, adminProperty, adminReceiver) {
            if (adminProperty === "listUsers") return async () => listLocalTestUsers();
            return Reflect.get(adminTarget, adminProperty, adminReceiver);
          },
        });
      }
      return Reflect.get(target, property, receiver);
    },
  });
}

export function createE2ETestAdmin(
  url: string,
  publishableKey: string,
  serviceRoleKey: string,
): SupabaseClient {
  if (process.env.PHASE11_TESTING_COORDINATOR_ENABLED === "true") {
    return createTestingCoordinatorClient(url, publishableKey, serviceRoleKey, process.env);
  }
  if (
    process.env.PHASE11_LOCAL_E2E_ENABLED !== "true"
    || url !== localApiUrl
    || process.env.AI_ENABLED !== "false"
    || !publishableKey
    || !serviceRoleKey
  ) {
    throw new Error("Privileged E2E administration is local-only; remote tests require a separately approved admin mechanism.");
  }
  const runtimeClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const publicClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return new Proxy(publicClient, {
    get(target, property, receiver) {
      if (property === "from") return (table: string) => new LocalAdminQuery(table);
      if (property === "rpc") return runtimeClient.rpc.bind(runtimeClient);
      if (property === "auth") return localAuthProxy(target.auth);
      return Reflect.get(target, property, receiver);
    },
  });
}
