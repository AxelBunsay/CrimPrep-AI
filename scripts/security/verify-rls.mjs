#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { compareLegacyRows, comparePolicyCatalogs, fingerprintPolicies } from "./rls-canonical.mjs";

const TARGETS = {
  "instance-a": { container: "supabase_db_crimprep-p11-20880fed9979", project: "crimprep-p11-20880fed9979", publishedPort: "56002" },
  replay: { container: "supabase_db_crimprep-p1211-b8e1", project: "crimprep-p1211-b8e1", publishedPort: "57022" },
};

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
ROLLBACK;
`;

function fail(message) {
  console.error(`RLS verification refused: ${message}`);
  process.exit(2);
}

function runDocker(args) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function targetMetadata(name) {
  const target = TARGETS[name];
  if (!target) fail(`unknown target '${name}'; allowed targets are instance-a and replay`);
  const dockerHost = runDocker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"]);
  if (!(dockerHost.startsWith("npipe://") || dockerHost.startsWith("unix://") || /^tcp:\/\/(127\.0\.0\.1|localhost):/.test(dockerHost))) {
    fail(`Docker context is not local (${dockerHost})`);
  }
  const containerName = runDocker(["inspect", "--format", "{{.Name}}", target.container]).replace(/^\//, "");
  if (containerName !== target.container) fail(`container identity mismatch for ${name}`);
  const project = runDocker(["inspect", "--format", '{{index .Config.Labels "com.docker.compose.project"}}', target.container]);
  if (project !== target.project) fail(`compose project mismatch for ${name}`);
  const running = runDocker(["inspect", "--format", "{{.State.Running}}", target.container]);
  if (running !== "true") fail(`${name} container is stopped`);
  const portMap = JSON.parse(runDocker(["inspect", "--format", "{{json .NetworkSettings.Ports}}", target.container]));
  const bindings = portMap["5432/tcp"] ?? [];
  if (bindings.length === 0 || bindings.some(binding => binding.HostPort !== target.publishedPort)) {
    fail(`${name} PostgreSQL port mapping does not match the authorized local port ${target.publishedPort}`);
  }
  return target;
}

function readSnapshot(name) {
  const target = targetMetadata(name);
  const output = runDocker(["exec", target.container, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-c", QUERY]);
  const lines = output.split(/\r?\n/).filter(Boolean);
  if (lines.length !== 2) fail(`${name} returned an unexpected catalog result shape`);
  const legacy = JSON.parse(lines[0]);
  const canonical = JSON.parse(lines[1]);
  if (legacy.database !== "postgres" || canonical.database !== "postgres") fail(`${name} connected to an unexpected database`);
  return { legacy, legacyRows: legacy.rows.map(value => JSON.parse(value)), canonical, canonicalRows: canonical.rows };
}

function summarize(name, snapshot) {
  const fingerprint = fingerprintPolicies(snapshot.canonicalRows);
  return {
    target: name,
    database: snapshot.canonical.database,
    postgresVersion: snapshot.canonical.postgresVersion,
    canonicalSearchPath: snapshot.canonical.searchPath,
    policyCount: fingerprint.count,
    canonicalSha256: fingerprint.sha256,
    legacySearchPath: snapshot.legacy.searchPath,
    legacyMd5: snapshot.legacy.md5,
    individualPolicySha256: fingerprint.records.map(({ schema, table, policy, sha256 }) => ({ schema, table, policy, sha256 })),
  };
}

function run() {
  const args = process.argv.slice(2);
  const allowed = new Set(["--target", "--compare", "--repeat", "--json"]);
  for (const arg of args) {
    if (arg.startsWith("--") && !allowed.has(arg)) fail(`unsupported option ${arg}`);
  }
  const targetIndex = args.indexOf("--target");
  const targetName = targetIndex >= 0 ? args[targetIndex + 1] : null;
  const compare = args.includes("--compare");
  const json = args.includes("--json");
  const repeatIndex = args.indexOf("--repeat");
  const repeats = repeatIndex >= 0 ? Number(args[repeatIndex + 1]) : 1;
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) fail("--repeat must be an integer from 1 through 10");
  if (compare && targetName) fail("use either --target or --compare");
  if (!compare && !targetName) fail("select --target instance-a|replay or --compare");
  const names = compare ? ["instance-a", "replay"] : [targetName];
  const runs = Object.fromEntries(names.map(name => [name, []]));
  for (let index = 0; index < repeats; index += 1) {
    for (const name of names) runs[name].push(readSnapshot(name));
  }

  const summaries = Object.fromEntries(names.map(name => [name, summarize(name, runs[name][0])]));
  const unstable = [];
  for (const name of names) {
    const fingerprints = new Set(runs[name].map(snapshot => fingerprintPolicies(snapshot.canonicalRows).sha256));
    const hashes = new Set(runs[name].map(snapshot => snapshot.legacy.md5));
    if (fingerprints.size > 1 || hashes.size > 1) unstable.push(name);
  }

  let comparison = null;
  if (compare) {
    const actual = runs["instance-a"][0];
    const expected = runs.replay[0];
    const definitions = comparePolicyCatalogs(actual.canonicalRows, expected.canonicalRows);
    const representationDifferences = definitions.equal ? compareLegacyRows(actual.legacyRows, expected.legacyRows) : [];
    comparison = {
      equal: definitions.equal,
      missing: definitions.missing,
      added: definitions.added,
      modified: definitions.modified,
      legacyMd5Equal: actual.legacy.md5 === expected.legacy.md5,
      canonicalSha256Equal: summaries["instance-a"].canonicalSha256 === summaries.replay.canonicalSha256,
      legacyRepresentationDifferences: representationDifferences,
      classification: definitions.equal
        ? (actual.legacy.md5 === expected.legacy.md5 ? "policy-definitions-equal" : (representationDifferences.length ? "role-order-representation-only" : "legacy-serialization-difference-policy-records-equal"))
        : "policy-catalog-difference-requires-review",
    };
  }

  const result = { readOnly: true, transaction: "REPEATABLE READ READ ONLY; ROLLBACK", repeats, unstable, targets: summaries, comparison };
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const [name, summary] of Object.entries(summaries)) {
      console.log(`${name}: ${summary.policyCount} policies; canonical SHA-256 ${summary.canonicalSha256}; legacy MD5 ${summary.legacyMd5}; PostgreSQL ${summary.postgresVersion}; search_path=${summary.canonicalSearchPath}`);
    }
    if (comparison) {
      console.log(`comparison: ${comparison.classification}; equal=${comparison.equal}; missing=${comparison.missing.length}; added=${comparison.added.length}; modified=${comparison.modified.length}; role-order-only=${comparison.legacyRepresentationDifferences.length}`);
      if (comparison.modified.length) console.log(JSON.stringify(comparison.modified, null, 2));
    }
    if (unstable.length) console.log(`unstable repeated reads: ${unstable.join(", ")}`);
  }
  if (unstable.length || (comparison && !comparison.equal)) process.exitCode = 1;
}

try {
  run();
} catch (error) {
  console.error(`RLS verification failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
