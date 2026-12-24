#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compareLegacyRows, comparePolicyCatalogs, fingerprintPolicies } from "./rls-canonical.mjs";
import { pinnedDockerArgs, sortMigrationVersions, validateContainerInspection, validateDockerOverrides, validateRlsSnapshot } from "./rls-target-guard.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const TARGETS = {
  "instance-a": { container: "supabase_db_crimprep-p11-20880fed9979", project: "crimprep-p11-20880fed9979", publishedPort: "56002" },
  replay: { container: "supabase_db_crimprep-p1211-b8e1", project: "crimprep-p1211-b8e1", publishedPort: "57022" },
  restored: {
    container: "crimprep-restored-20261212-db-1",
    project: "crimprep-restored-20261212",
    image: "public.ecr.aws/supabase/postgres:17.12.0.006",
    requireUnpublishedPorts: true,
    network: "crimprep-restored-20261212_default",
  },
};
const EXPECTED_POLICY_COUNT = 100;

const MIGRATION_DIRECTORY = join(ROOT, "supabase", "migrations");
const EXPECTED_MIGRATIONS = readdirSync(MIGRATION_DIRECTORY)
  .filter((file) => file.endsWith(".sql"))
  .map((file) => {
    const match = /^(\d+)_/.exec(basename(file));
    if (!match) throw new Error(`Migration filename has no numeric version: ${basename(file)}`);
    return match[1];
  });
const SORTED_EXPECTED_MIGRATIONS = sortMigrationVersions(EXPECTED_MIGRATIONS);
// Pin the historical baseline, rather than assuming the additive migration is still uncommitted.
const HISTORICAL_MIGRATION_COMMIT = "62dfda5";
const HISTORICAL_MIGRATION_FILES = execFileSync("git", ["ls-tree", "-r", "--name-only", HISTORICAL_MIGRATION_COMMIT, "--", "supabase/migrations"], {
  cwd: ROOT,
  encoding: "utf8",
}).trim().split(/\r?\n/).filter((file) => file.endsWith(".sql"));
const HISTORICAL_MIGRATION_VERSIONS = sortMigrationVersions(HISTORICAL_MIGRATION_FILES.map((file) => {
  const match = /(?:^|\/)(\d+)_/.exec(file);
  if (!match) throw new Error(`Historical migration filename has no numeric version: ${basename(file)}`);
  return match[1];
}));
const ADDITIVE_MIGRATION_VERSIONS = ["202612180001", "202612200001", "202612210001"];

const newMigrationVersions = SORTED_EXPECTED_MIGRATIONS.filter((version) => !HISTORICAL_MIGRATION_VERSIONS.includes(version));
const changedMigrationFiles = [
  ...execFileSync("git", ["diff", "--name-only", HISTORICAL_MIGRATION_COMMIT, "--", "supabase/migrations"], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim().split(/\r?\n/).filter(Boolean),
  ...execFileSync("git", ["ls-files", "--others", "--exclude-standard", "--", "supabase/migrations"], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim().split(/\r?\n/).filter(Boolean),
].sort();
if (HISTORICAL_MIGRATION_VERSIONS.length !== 48 || new Set(HISTORICAL_MIGRATION_VERSIONS).size !== HISTORICAL_MIGRATION_VERSIONS.length ||
    SORTED_EXPECTED_MIGRATIONS.length !== 51 || new Set(SORTED_EXPECTED_MIGRATIONS).size !== SORTED_EXPECTED_MIGRATIONS.length ||
    JSON.stringify(newMigrationVersions) !== JSON.stringify(ADDITIVE_MIGRATION_VERSIONS) ||
    HISTORICAL_MIGRATION_VERSIONS.some((version) => !SORTED_EXPECTED_MIGRATIONS.includes(version)) ||
    changedMigrationFiles.length !== 3 ||
    !changedMigrationFiles.includes("supabase/migrations/202612180001_academic_content_security_hardening.sql") ||
    !changedMigrationFiles.includes("supabase/migrations/202612200001_lesson_academic_review_workflow.sql") ||
    !changedMigrationFiles.includes("supabase/migrations/202612210001_academic_import_receipts.sql")) {
  throw new Error("Repository migration set must preserve the committed 48-version history and add only the approved additive hardening migrations.");
}

const QUERY = `
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL standard_conforming_strings = on;
SET LOCAL row_security = off;
SET LOCAL search_path = "$user", public, extensions;
SELECT jsonb_build_object(
  'kind', 'legacy',
  'database', current_database(),
  'searchPath', current_setting('search_path'),
  'postgresVersion', current_setting('server_version'),
  'md5', md5(string_agg(row_to_json(p)::text, '' ORDER BY schemaname, tablename, policyname)),
  'rows', coalesce(jsonb_agg(row_to_json(p)::text ORDER BY schemaname, tablename, policyname), '[]'::jsonb)
)::text
FROM pg_catalog.pg_policies p
WHERE schemaname IN ('public', 'storage');
SET LOCAL search_path = pg_catalog;
SELECT jsonb_build_object(
  'kind', 'canonical',
  'database', current_database(),
  'searchPath', current_setting('search_path'),
  'postgresVersion', current_setting('server_version'),
  'rows', coalesce(jsonb_agg(jsonb_build_object(
    'schema', schemaname,
    'table', tablename,
    'policy', policyname,
    'command', cmd,
    'permissive', permissive,
    'roles', ARRAY(SELECT r FROM unnest(roles) AS r ORDER BY r COLLATE "C"),
    'using', qual,
    'check', with_check
  ) ORDER BY schemaname COLLATE "C", tablename COLLATE "C", policyname COLLATE "C"), '[]'::jsonb)
)::text
FROM pg_catalog.pg_policies
WHERE schemaname IN ('public', 'storage');
SELECT jsonb_build_object(
  'kind', 'migration-ledger',
  'database', current_database(),
  'versions', coalesce(jsonb_agg(version::text ORDER BY version::text), '[]'::jsonb)
)::text
FROM supabase_migrations.schema_migrations;
ROLLBACK;
`;

function fail(message) {
  console.error(`RLS verification refused: ${message}`);
  process.exit(2);
}

function runBootstrapDocker(args, env) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env }).trim();
}

function resolveDockerAccess() {
  const contextOverride = process.env.DOCKER_CONTEXT?.trim();
  const bootstrapEnv = { ...process.env };
  for (const name of ["DOCKER_CONTEXT", "DOCKER_HOST", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH", "DOCKER_API_VERSION"]) delete bootstrapEnv[name];

  const contextName = contextOverride || runBootstrapDocker(["context", "show"], bootstrapEnv);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(contextName)) fail("effective Docker context name is invalid");
  const endpoint = runBootstrapDocker(["--context", contextName, "context", "inspect", contextName, "--format", "{{.Endpoints.docker.Host}}"], bootstrapEnv);
  let childEnv;
  try {
    childEnv = validateDockerOverrides(process.env, contextName, endpoint);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
  const run = (args) => runBootstrapDocker(pinnedDockerArgs(contextName, args), childEnv);
  return { contextName, endpoint, childEnv, run };
}

function inspectTarget(name, docker) {
  const target = TARGETS[name];
  if (!target) fail(`unknown target '${name}'; allowed targets are instance-a, replay, and restored`);
  const raw = docker.run(["inspect", "--type=container", target.container]);
  let inspection;
  try {
    inspection = JSON.parse(raw);
    return { target, container: validateContainerInspection(inspection, target) };
  } catch (error) {
    fail(error instanceof Error ? error.message : "container inspection failed");
  }
}

function readSnapshot(name, docker) {
  const { target, container } = inspectTarget(name, docker);
  const output = docker.run(["exec", container.id, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-c", QUERY]);
  const lines = output.split(/\r?\n/).filter(Boolean);
  if (lines.length !== 3) fail(`${name} returned an unexpected catalog or ledger result shape`);
  let legacy;
  let canonical;
  let ledger;
  try {
    [legacy, canonical, ledger] = lines.map((line) => JSON.parse(line));
  } catch {
    fail(`${name} returned invalid JSON from its verified container`);
  }
  const legacyRows = legacy.rows.map((value) => JSON.parse(value));
  const canonicalRows = canonical.rows;
  const schemaCounts = Object.groupBy(canonicalRows, (row) => row.schema);
  const normalizedSchemaCounts = Object.fromEntries(Object.entries(schemaCounts).map(([schema, rows]) => [schema, rows.length]));
  try {
    validateRlsSnapshot({ database: canonical.database, migrations: ledger.versions, policies: canonicalRows, schemaCounts: normalizedSchemaCounts }, SORTED_EXPECTED_MIGRATIONS, EXPECTED_POLICY_COUNT);
  } catch (error) {
    fail(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (legacy.database !== "postgres" || ledger.database !== "postgres") fail(`${name} connected to an unexpected database`);
  return { target, legacy, legacyRows, canonical, canonicalRows, ledger };
}

function summarize(name, snapshot) {
  const fingerprint = fingerprintPolicies(snapshot.canonicalRows);
  const grouped = Object.groupBy(fingerprint.records, (row) => row.schema);
  return {
    target: name,
    container: snapshot.target.container,
    database: snapshot.canonical.database,
    postgresVersion: snapshot.canonical.postgresVersion,
    canonicalSearchPath: snapshot.canonical.searchPath,
    policyCount: fingerprint.count,
    schemaCounts: Object.fromEntries(Object.entries(grouped).map(([schema, rows]) => [schema, rows.length])),
    canonicalSha256: fingerprint.sha256,
    legacySearchPath: snapshot.legacy.searchPath,
    legacyMd5: snapshot.legacy.md5,
    migrationCount: snapshot.ledger.versions.length,
    migrationFirst: snapshot.ledger.versions[0],
    migrationLast: snapshot.ledger.versions.at(-1),
    individualPolicySha256: fingerprint.records.map(({ schema, table, policy, sha256 }) => ({ schema, table, policy, sha256 })),
  };
}

function run() {
  const args = process.argv.slice(2);
  const allowed = new Set(["--target", "--compare", "--repeat", "--json"]);
  for (let index = 0; index < args.length; index += 1) {
    if (args[index].startsWith("--") && !allowed.has(args[index])) fail(`unsupported option ${args[index]}`);
    if (["--target", "--repeat"].includes(args[index]) && (!args[index + 1] || args[index + 1].startsWith("--"))) fail(`${args[index]} requires a value`);
  }
  const targetIndex = args.indexOf("--target");
  const targetName = targetIndex >= 0 ? args[targetIndex + 1] : null;
  const compare = args.includes("--compare");
  const json = args.includes("--json");
  const repeatIndex = args.indexOf("--repeat");
  const repeats = repeatIndex >= 0 ? Number(args[repeatIndex + 1]) : 1;
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) fail("--repeat must be an integer from 1 through 10");
  if (compare && targetName) fail("use either --target or --compare");
  if (!compare && !targetName) fail("select --target instance-a|replay|restored or --compare");
  if (!compare && !Object.hasOwn(TARGETS, targetName)) fail(`unknown target '${targetName}'; allowed targets are instance-a, replay, and restored`);

  const docker = resolveDockerAccess();
  const names = compare ? ["instance-a", "replay"] : [targetName];
  const runs = Object.fromEntries(names.map((name) => [name, []]));
  for (let index = 0; index < repeats; index += 1) {
    for (const name of names) runs[name].push(readSnapshot(name, docker));
  }

  const summaries = Object.fromEntries(names.map((name) => [name, summarize(name, runs[name][0])]));
  const unstable = [];
  for (const name of names) {
    const fingerprints = new Set(runs[name].map((snapshot) => fingerprintPolicies(snapshot.canonicalRows).sha256));
    const hashes = new Set(runs[name].map((snapshot) => snapshot.legacy.md5));
    if (fingerprints.size > 1 || hashes.size > 1) unstable.push(name);
  }

  let comparison = null;
  if (compare) {
    const actual = runs["instance-a"][0];
    const expected = runs.replay[0];
    const definitions = comparePolicyCatalogs(actual.canonicalRows, expected.canonicalRows);
    const representationDifferences = definitions.equal ? compareLegacyRows(actual.legacyRows, expected.legacyRows) : [];
    const ledgersEqual = JSON.stringify(actual.ledger.versions) === JSON.stringify(expected.ledger.versions);
    comparison = {
      equal: definitions.equal && ledgersEqual,
      missing: definitions.missing,
      added: definitions.added,
      modified: definitions.modified,
      legacyMd5Equal: actual.legacy.md5 === expected.legacy.md5,
      canonicalSha256Equal: summaries["instance-a"].canonicalSha256 === summaries.replay.canonicalSha256,
      migrationLedgerEqual: ledgersEqual,
      legacyRepresentationDifferences: representationDifferences,
      classification: definitions.equal && ledgersEqual
        ? (actual.legacy.md5 === expected.legacy.md5 ? "policy-definitions-and-migration-ledger-equal" : (representationDifferences.length ? "role-order-representation-only" : "legacy-serialization-difference-policy-records-equal"))
        : "policy-or-migration-catalog-difference-requires-review",
    };
  }

  const result = { readOnly: true, transaction: "REPEATABLE READ READ ONLY; ROLLBACK", dockerContext: docker.contextName, localDockerEndpoint: docker.endpoint, repeats, unstable, targets: summaries, comparison };
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const [name, summary] of Object.entries(summaries)) {
      console.log(`${name}: ${summary.policyCount} policies; canonical SHA-256 ${summary.canonicalSha256}; legacy MD5 ${summary.legacyMd5}; PostgreSQL ${summary.postgresVersion}; migrations ${summary.migrationCount} (${summary.migrationFirst}..${summary.migrationLast})`);
    }
    if (comparison) console.log(`comparison: ${comparison.classification}; equal=${comparison.equal}; missing=${comparison.missing.length}; added=${comparison.added.length}; modified=${comparison.modified.length}; ledger-equal=${comparison.migrationLedgerEqual}; role-order-only=${comparison.legacyRepresentationDifferences.length}`);
    if (unstable.length) console.log(`unstable repeated reads: ${unstable.join(", ")}`);
  }
  if (unstable.length || (comparison && !comparison.equal)) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    run();
  } catch (error) {
    console.error(`RLS verification failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
