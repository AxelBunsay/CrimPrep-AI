import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { link, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createPsqlScript,
  createTestingRunManifest,
  assertTestingStoragePath,
  resolveTestingCleanupOwner,
  sameTestingQuota,
  TESTING_SUPABASE_URL,
  validateTestingDatabaseEnvironment,
  validateTestingAdminEnvironment,
  validateTestingRunManifest,
  type Environment,
  type QuotaSnapshot,
  type TestingRunManifest,
} from "./testing-admin-contract.ts";
import {
  assertTestingAclPreflight,
  testingAclPreflightSql,
  type TestingAclPreflight,
} from "./testing-admin-preflight.ts";
import {
  createTestingAdminCoordinator,
  executeTestingAdminQuery,
} from "./testing-admin-coordinator.ts";

type JsonRecord = Record<string, unknown>;

const manifestRootName = "CrimPrepAI/phase11/testing-admin";
const postgresClientContainer = "supabase_db_crimprep-p11-20880fed9979";
const postgresClientProject = "crimprep-p11-20880fed9979";
const quotaFields = [
  "id",
  "app_limit",
  "user_limit",
  "window_minutes",
  "reservation_timeout_minutes",
  "updated_at",
] as const;
const usage = "Usage: testing-admin.ts prepare | set-quota --run-id UUID --app-limit N --user-limit N | cleanup --run-id UUID | serve --run-id UUID";

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function readDatabaseUrl(env: Environment): URL {
  return validateTestingDatabaseEnvironment(env);
}

function runPsql(sql: string, env: Environment): string {
  const databaseUrl = readDatabaseUrl(env);
  assertLocalPsqlContainer();
  const result = spawnSync("docker", [
    "exec",
    "-i",
    postgresClientContainer,
    "psql",
    "-X",
    "--no-psqlrc",
    "--no-password",
    "-v",
    "ON_ERROR_STOP=1",
    "-A",
    "-t",
    "-q",
    "-f",
    "-",
  ], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
    env: dockerEnvironment(env),
    input: createPsqlScript(databaseUrl, sql),
  });
  if (result.error || result.status !== 0) {
    throw new Error("The isolated Testing database administration command failed; detailed output was withheld.");
  }
  return result.stdout.trim();
}

function dockerEnvironment(env: Environment): NodeJS.ProcessEnv {
  const childEnv: NodeJS.ProcessEnv = { NODE_ENV: "development" };
  for (const name of ["PATH", "Path", "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "HOME"]) {
    if (env[name]) childEnv[name] = env[name];
  }
  return childEnv;
}

function assertLocalPsqlContainer(): void {
  const context = spawnSync("docker", ["context", "show"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
    env: dockerEnvironment(process.env),
  });
  const endpoint = spawnSync("docker", ["context", "inspect", "desktop-linux", "--format", "{{.Endpoints.docker.Host}}"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
    env: dockerEnvironment(process.env),
  });
  const engine = spawnSync("docker", ["info", "--format", "{{.OperatingSystem}}|{{.Name}}|{{.OSType}}"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
    env: dockerEnvironment(process.env),
  });
  const target = spawnSync("docker", [
    "inspect",
    "--format",
    "{{.Name}}|{{.State.Health.Status}}|{{index .Config.Labels \"com.supabase.cli.project\"}}",
    postgresClientContainer,
  ], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
    env: dockerEnvironment(process.env),
  });
  if (context.error || context.status !== 0 || context.stdout.trim() !== "desktop-linux"
    || endpoint.error || endpoint.status !== 0 || endpoint.stdout.trim() !== "npipe:////./pipe/dockerDesktopLinuxEngine"
    || engine.error || engine.status !== 0 || engine.stdout.trim() !== "Docker Desktop|docker-desktop|linux"
    || target.error || target.status !== 0
    || target.stdout.trim() !== `/${postgresClientContainer}|healthy|${postgresClientProject}`) {
    throw new Error("The existing PostgreSQL client container could not be verified as the local Phase 11 Docker target.");
  }
}

function assertDevelopmentBranch(): void {
  const result = spawnSync("git", ["branch", "--show-current"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
  });
  if (result.error || result.status !== 0 || result.stdout.trim() !== "development") {
    throw new Error("Testing administration is restricted to the development branch.");
  }
}

function parseJson<T>(value: string, description: string): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    throw new Error(`The Testing admin process received an invalid ${description} response.`);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertQuota(value: unknown): asserts value is QuotaSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("The Testing quota record is missing.");
  }
  const quota = value as Record<string, unknown>;
  if (Object.keys(quota).length !== quotaFields.length
    || quota.id !== true
    || ["app_limit", "user_limit", "window_minutes", "reservation_timeout_minutes"]
      .some((field) => !Number.isSafeInteger(quota[field]) || Number(quota[field]) < 1)
    || typeof quota.updated_at !== "string"
    || !Number.isFinite(Date.parse(quota.updated_at))) {
    throw new Error("The Testing quota record does not match the complete approved row shape.");
  }
}

function quotaSql(): string {
  return `select pg_catalog.json_build_object(${quotaFields
    .map((field) => `${sqlLiteral(field)}, ${field}`)
    .join(", ")})::text from public.ai_quota_config where id = true;`;
}

function readQuota(env: Environment): QuotaSnapshot {
  const output = runPsql(quotaSql(), env);
  const quota = parseJson<unknown>(output, "quota");
  assertQuota(quota);
  return quota;
}

function assertTestingPreflight(env: Environment): QuotaSnapshot {
  const result = parseJson<TestingAclPreflight>(
    runPsql(testingAclPreflightSql(), env),
    "full ACL/RPC preflight",
  );
  assertTestingAclPreflight(result);
  assertQuota(result.quota);
  return result.quota;
}

function manifestDirectory(env: Environment): string {
  const localAppData = env.LOCALAPPDATA;
  if (!localAppData) throw new Error("LOCALAPPDATA is required for the run-scoped manifest.");
  const root = path.resolve(localAppData, manifestRootName);
  const relative = path.relative(process.cwd(), root);
  if (relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))) {
    throw new Error("Refusing to store Testing manifests inside the repository.");
  }
  return root;
}

function manifestFile(runId: string, env: Environment): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) {
    throw new Error("The Testing run ID must be a UUID.");
  }
  return path.join(manifestDirectory(env), `${runId}.json`);
}

async function saveManifest(file: string, manifest: TestingRunManifest, create = false): Promise<void> {
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600,
  });
  try {
    if (create) {
      await link(temporary, file);
      await rm(temporary);
    } else {
      await rename(temporary, file);
    }
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function loadManifest(runId: string, env: Environment): Promise<{ file: string; manifest: TestingRunManifest }> {
  const file = manifestFile(runId, env);
  const contents = await readFile(file, "utf8");
  return { file, manifest: validateTestingRunManifest(parseJson(contents, "run manifest")) };
}

function adminAuthKey(env: Environment): string {
  const key = env.PHASE11_TESTING_ADMIN_AUTH_KEY;
  if (!key) throw new Error("The separate Testing Auth-administrator key is required.");
  return key;
}

async function authRequest(
  env: Environment,
  route: string,
  method: "POST" | "DELETE",
  body?: JsonRecord,
): Promise<JsonRecord | null> {
  const response = await fetch(new URL(route, TESTING_SUPABASE_URL), {
    method,
    redirect: "error",
    headers: {
      apikey: adminAuthKey(env),
      Authorization: `Bearer ${adminAuthKey(env)}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Testing Auth/Storage administration failed with HTTP ${response.status}; response body withheld.`);
  }
  if (response.status === 204) return null;
  return parseJson<JsonRecord>(await response.text(), "Auth/Storage");
}

async function listSyntheticUsers(env: Environment, manifest: TestingRunManifest): Promise<Array<{
  id: string;
  email: string;
  run_id: string | null;
}>> {
  const found: Array<{ id: string; email: string; run_id: string | null }> = [];
  const expectedEmails = new Set(manifest.owners.map((owner) => owner.email.toLowerCase()));
  for (let page = 1; page <= 100; page += 1) {
    const response = await fetch(
      new URL(`/auth/v1/admin/users?page=${page}&per_page=1000`, TESTING_SUPABASE_URL),
      {
        method: "GET",
        redirect: "error",
        headers: {
          apikey: adminAuthKey(env),
          Authorization: `Bearer ${adminAuthKey(env)}`,
        },
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok) {
      throw new Error(`Testing Auth user lookup failed with HTTP ${response.status}; response body withheld.`);
    }
    const result = parseJson<unknown>(await response.text(), "Auth users");
    const users = isRecord(result) && Array.isArray(result.users) ? result.users : null;
    if (!users) throw new Error("Testing Auth returned an invalid user listing.");
    for (const candidate of users) {
      if (!isRecord(candidate) || typeof candidate.id !== "string" || typeof candidate.email !== "string") continue;
      if (!expectedEmails.has(candidate.email.toLowerCase())) continue;
      const metadata = isRecord(candidate.user_metadata) ? candidate.user_metadata : {};
      found.push({
        id: candidate.id,
        email: candidate.email,
        run_id: typeof metadata.phase11_run_id === "string" ? metadata.phase11_run_id : null,
      });
    }
    if (users.length < 1000) return found;
  }
  throw new Error("Synthetic Auth lookup exceeded its bounded pagination limit.");
}

async function createSyntheticOwner(
  env: Environment,
  runId: string,
  role: "owner-a" | "owner-b",
  password: string,
): Promise<{ email: string; id: string }> {
  const email = `phase11-${runId}-${role}@example.test`;
  const response = await authRequest(env, "/auth/v1/admin/users", "POST", {
    email,
    password,
    email_confirm: true,
    user_metadata: { phase11_run_id: runId },
  });
  const user = response?.user && typeof response.user === "object"
    ? response.user as JsonRecord
    : response;
  if (typeof user?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(user.id) || user.email !== email) {
    throw new Error("Testing Auth did not return the expected synthetic owner identity.");
  }
  return { email, id: user.id };
}

function exactOwnerCleanupAssertion(manifest: TestingRunManifest): string {
  const ids = manifest.owners.map((owner) => owner.id).filter((id): id is string => Boolean(id));
  const idArray = ids.length ? `array[${ids.map((id) => `${sqlLiteral(id)}::uuid`).join(", ")}]` : "array[]::uuid[]";
  return `
    do $phase11_testing_cleanup_assert$
    declare
      owner_ids uuid[] := ${idArray};
      remaining_count bigint;
      relation record;
    begin
      for relation in
        select distinct c.relname
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        join pg_catalog.pg_attribute a on a.attrelid = c.oid
        where n.nspname = 'public' and c.relkind in ('r', 'p')
          and a.attname = 'owner_id' and a.attnum > 0 and not a.attisdropped
      loop
        execute pg_catalog.format(
          'select count(*) from public.%I where owner_id::text = any($1)',
          relation.relname
        ) into remaining_count using owner_ids::text[];
        if remaining_count <> 0 then
          raise exception 'run-owned application rows remain';
        end if;
      end loop;
    end
    $phase11_testing_cleanup_assert$;
  `;
}

function deleteSyntheticOwnerRows(manifest: TestingRunManifest): string {
  const ids = manifest.owners.map((owner) => owner.id).filter((id): id is string => Boolean(id));
  if (!ids.length) return "select 0;";
  const idArray = `array[${ids.map((id) => `${sqlLiteral(id)}::uuid`).join(", ")}]`;
  return `
    do $phase11_testing_owner_cleanup$
    declare
      owner_ids uuid[] := ${idArray};
      relation record;
      affected bigint;
      deleted bigint;
      blocked boolean;
      passes integer := 0;
    begin
      loop
        passes := passes + 1;
        if passes > 100 then
          raise exception 'run-owned cleanup exceeded its bounded retry count';
        end if;
        deleted := 0;
        blocked := false;
        for relation in
          select distinct c.relname
          from pg_catalog.pg_class c
          join pg_catalog.pg_namespace n on n.oid = c.relnamespace
          join pg_catalog.pg_attribute a on a.attrelid = c.oid
          where n.nspname = 'public' and c.relkind in ('r', 'p')
            and a.attname = 'owner_id' and a.attnum > 0 and not a.attisdropped
        loop
          begin
            execute pg_catalog.format(
              'delete from public.%I where owner_id::text = any($1)',
              relation.relname
            ) using owner_ids::text[];
            get diagnostics affected = row_count;
            deleted := deleted + affected;
          exception when foreign_key_violation then
            blocked := true;
          end;
        end loop;
        exit when deleted = 0 and not blocked;
        if deleted = 0 and blocked then
          raise exception 'run-owned rows could not be deleted with exact owner IDs';
        end if;
      end loop;
    end
    $phase11_testing_owner_cleanup$;
  `;
}

async function prepare(env: Environment): Promise<void> {
  validateTestingAdminEnvironment(env);
  const runId = randomUUID();
  const file = manifestFile(runId, env);
  const quota = assertTestingPreflight(env);
  const manifest = createTestingRunManifest(runId, quota);
  await mkdir(path.dirname(file), { recursive: true });
  await saveManifest(file, manifest, true);
  process.stdout.write(`Prepared Testing run ${runId}; manifest stored outside the repository.\n`);

  const passwords = [
    env.PHASE11_TESTING_OWNER_A_PASSWORD,
    env.PHASE11_TESTING_OWNER_B_PASSWORD,
  ];
  if (passwords.some((password) => !password || password.length < 12)) {
    manifest.state = "cleanup-required";
    await saveManifest(file, manifest);
    throw new Error("Two synthetic owner passwords of at least 12 characters are required.");
  }

  try {
    for (const [index, owner] of manifest.owners.entries()) {
      const role = owner.role;
      const created = await createSyntheticOwner(env, runId, role, passwords[index]!);
      owner.email = created.email;
      owner.id = created.id;
      await saveManifest(file, manifest);
    }
    manifest.state = "prepared";
    await saveManifest(file, manifest);
    process.stdout.write(`Synthetic Testing owners prepared for run ${runId}.\n`);
  } catch (error) {
    manifest.state = "cleanup-required";
    await saveManifest(file, manifest);
    throw error;
  }
}

async function setQuota(env: Environment, runId: string, appLimit: number, userLimit: number): Promise<void> {
  validateTestingDatabaseEnvironment(env);
  if (![appLimit, userLimit].every((value) => Number.isSafeInteger(value) && value >= 1)) {
    throw new Error("Quota limits must be positive safe integers.");
  }
  const { file, manifest } = await loadManifest(runId, env);
  if (manifest.state !== "prepared") throw new Error("Quota changes require a prepared run manifest.");
  const current = readQuota(env);
  if (!sameTestingQuota(current, manifest.quotaCurrent)) {
    throw new Error("Testing quota changed outside this run; refusing to overwrite the unexpected state.");
  }
  const expected: QuotaSnapshot = {
    ...current,
    app_limit: appLimit,
    user_limit: userLimit,
  };
  manifest.quotaCurrent = expected;
  await saveManifest(file, manifest);
  const sql = `
    with updated as (
      update public.ai_quota_config
      set app_limit = ${appLimit},
          user_limit = ${userLimit},
          updated_at = ${sqlLiteral(current.updated_at)}::timestamptz
      where id = true
        and app_limit = ${current.app_limit}
        and user_limit = ${current.user_limit}
        and window_minutes = ${current.window_minutes}
        and reservation_timeout_minutes = ${current.reservation_timeout_minutes}
        and updated_at = ${sqlLiteral(current.updated_at)}::timestamptz
      returning ${quotaFields.join(", ")}
    )
    select pg_catalog.row_to_json(updated)::text from updated;
  `;
  const updated = parseJson<unknown>(runPsql(sql, env), "updated quota");
  assertQuota(updated);
  if (!sameTestingQuota(updated, expected)) {
    throw new Error("The applied quota row differed from the recorded compare-before-update value.");
  }
  manifest.quotaCurrent = updated;
  await saveManifest(file, manifest);
}

async function restoreQuota(env: Environment, manifest: TestingRunManifest): Promise<void> {
  const baseline = manifest.quotaBaseline;
  const current = readQuota(env);
  const matchesExpected = sameTestingQuota(current, manifest.quotaCurrent) || sameTestingQuota(current, baseline);
  if (!matchesExpected) {
    throw new Error("Testing quota changed outside the recorded run; refusing to overwrite the unexpected state.");
  }
  runPsql(`
    update public.ai_quota_config
    set app_limit = ${baseline.app_limit},
        user_limit = ${baseline.user_limit},
        window_minutes = ${baseline.window_minutes},
        reservation_timeout_minutes = ${baseline.reservation_timeout_minutes},
        updated_at = ${sqlLiteral(baseline.updated_at)}::timestamptz
    where id = true
      and app_limit = ${current.app_limit}
      and user_limit = ${current.user_limit}
      and window_minutes = ${current.window_minutes}
      and reservation_timeout_minutes = ${current.reservation_timeout_minutes}
      and updated_at = ${sqlLiteral(current.updated_at)}::timestamptz;
  `, env);
  const restored = readQuota(env);
  if (!sameTestingQuota(restored, baseline)) {
    throw new Error("Testing quota restoration did not match the original snapshot.");
  }
  manifest.quotaCurrent = restored;
}

async function removeRunStorage(env: Environment, manifest: TestingRunManifest): Promise<void> {
  const groups = new Map<string, string[]>();
  for (const owner of manifest.owners) {
    if (!owner.id) continue;
    groups.set(owner.id, await listStoragePaths(env, owner.id));
  }
  for (const [ownerId, names] of groups) {
    for (const name of names) {
      assertTestingStoragePath(ownerId, name, manifest);
    }
    for (let index = 0; index < names.length; index += 100) {
      await authRequest(env, "/storage/v1/object/review-materials", "DELETE", {
        prefixes: names.slice(index, index + 100),
      });
    }
  }
  for (const [ownerId] of groups) {
    if ((await listStoragePaths(env, ownerId)).length) {
      throw new Error("Synthetic Storage objects remain after exact-prefix cleanup.");
    }
  }
}

async function listStoragePaths(env: Environment, ownerId: string): Promise<string[]> {
  const found: string[] = [];
  const visit = async (prefix: string, depth: number): Promise<void> => {
    if (depth > 8 || found.length > 10_000) {
      throw new Error("Storage listing exceeded its bounded synthetic-owner traversal.");
    }
    for (let page = 0; page < 100; page += 1) {
      const response = await fetch(new URL("/storage/v1/object/list/review-materials", TESTING_SUPABASE_URL), {
        method: "POST",
        redirect: "error",
        headers: {
          apikey: adminAuthKey(env),
          Authorization: `Bearer ${adminAuthKey(env)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ prefix, limit: 1000, offset: page * 1000 }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) {
        throw new Error(`Testing Storage listing failed with HTTP ${response.status}; response body withheld.`);
      }
      const rows = parseJson<unknown>(await response.text(), "Storage listing");
      if (!Array.isArray(rows)) throw new Error("Testing Storage returned an invalid object listing.");
      for (const item of rows) {
        if (!isRecord(item) || typeof item.name !== "string" || !item.name || item.name.includes("..")) {
          throw new Error("Testing Storage returned an invalid object path.");
        }
        const path = `${prefix}/${item.name}`;
        if (item.id === null) {
          await visit(path, depth + 1);
        } else if (typeof item.id === "string") {
          if (!path.startsWith(`${ownerId}/`)) throw new Error("Storage listing escaped the synthetic owner prefix.");
          found.push(path);
        } else {
          throw new Error("Testing Storage returned an object without a verified file/folder marker.");
        }
      }
      if (rows.length < 1000) return;
    }
    throw new Error("Storage listing exceeded its bounded page count.");
  };
  await visit(ownerId, 0);
  return found;
}

async function cleanup(env: Environment, runId: string): Promise<void> {
  validateTestingAdminEnvironment(env);
  const { file, manifest } = await loadManifest(runId, env);
  manifest.state = "cleanup-required";
  await saveManifest(file, manifest);

  await restoreQuota(env, manifest);

  const users = await listSyntheticUsers(env, manifest);
  for (const user of users) {
    resolveTestingCleanupOwner(user, manifest);
  }
  await saveManifest(file, manifest);

  await removeRunStorage(env, manifest);
  for (const user of users) {
    await authRequest(env, `/auth/v1/admin/users/${encodeURIComponent(user.id)}`, "DELETE");
  }
  const remainingUsers = await listSyntheticUsers(env, manifest);
  if (remainingUsers.length) throw new Error("Synthetic Auth users remain after exact-ID cleanup.");
  runPsql(deleteSyntheticOwnerRows(manifest), env);
  runPsql(exactOwnerCleanupAssertion(manifest), env);
  await rm(file);
  process.stdout.write(`Testing run ${runId} cleaned; quota restored and exact-owner cleanup verified.\n`);
}

async function serveCoordinator(env: Environment, runId: string): Promise<void> {
  validateTestingDatabaseEnvironment(env);
  if (env.PHASE11_TESTING_ADMIN_AUTH_KEY) {
    throw new Error("The coordinator must not receive the separate Auth-administrator credential.");
  }
  const { file, manifest } = await loadManifest(runId, env);
  if (manifest.state !== "prepared") throw new Error("The coordinator requires a prepared Testing run.");
  const quota = assertTestingPreflight(env);
  if (!sameTestingQuota(quota, manifest.quotaCurrent)) {
    throw new Error("Testing quota differs from the prepared run manifest; recover before serving E2E requests.");
  }
  const token = randomBytes(32).toString("base64url");
  const server = createTestingAdminCoordinator({
    manifest,
    token,
    saveManifest: async (current) => saveManifest(file, current),
    query: (query) => executeTestingAdminQuery(
      query,
      manifest,
      (sql) => runPsql(sql, env),
      async (current) => saveManifest(file, current),
    ),
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("The Testing coordinator did not bind to a loopback TCP port.");
  }
  process.stdout.write(
    `Testing coordinator ready at http://127.0.0.1:${address.port}\n` +
    `Run ID: ${runId}\n` +
    `Coordinator token (pass only to the Playwright runner): ${token}\n` +
    "Database and Auth administrator credentials remain in this process.\n",
  );
  await once(server, "close");
}

function parseArguments(argv: string[]): { action: string; runId?: string; appLimit?: number; userLimit?: number } {
  const [action, ...args] = argv;
  const allowed = action === "set-quota"
    ? new Set(["--run-id", "--app-limit", "--user-limit"])
    : action === "cleanup" || action === "serve"
      ? new Set(["--run-id"])
      : new Set<string>();
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 1) {
    const [key, inlineValue] = args[index]!.split("=", 2);
    if (!key?.startsWith("--") || !allowed.has(key) || values.has(key)) {
      throw new Error("Unknown or duplicate named command argument.");
    }
    const value = inlineValue ?? args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${key}.`);
    values.set(key, value);
    if (inlineValue === undefined) index += 1;
  }
  return {
    action: action ?? "",
    runId: values.get("--run-id"),
    appLimit: values.has("--app-limit") ? Number(values.get("--app-limit")) : undefined,
    userLimit: values.has("--user-limit") ? Number(values.get("--user-limit")) : undefined,
  };
}

async function main(argv: string[], env: Environment): Promise<void> {
  if (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h")) {
    process.stdout.write(`${usage}\n`);
    return;
  }
  assertDevelopmentBranch();
  const args = parseArguments(argv);
  if (args.action === "prepare") return prepare(env);
  if (args.action === "set-quota" && args.runId && args.appLimit !== undefined && args.userLimit !== undefined) {
    return setQuota(env, args.runId, args.appLimit, args.userLimit);
  }
  if (args.action === "cleanup" && args.runId) return cleanup(env, args.runId);
  if (args.action === "serve" && args.runId) return serveCoordinator(env, args.runId);
  throw new Error(usage);
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main(process.argv.slice(2), process.env)
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Testing administration failed.";
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    });
}
