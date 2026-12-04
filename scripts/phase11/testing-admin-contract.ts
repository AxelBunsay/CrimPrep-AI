export const TESTING_PROJECT_REF = "wuotozejmcgnqclsdufx";
export const TESTING_SUPABASE_URL = `https://${TESTING_PROJECT_REF}.supabase.co`;
export const TESTING_DATABASE_HOST = `db.${TESTING_PROJECT_REF}.supabase.co`;
export const TESTING_MIGRATION_VERSION = "20261204064939";

export type Environment = Record<string, string | undefined>;

export type QuotaSnapshot = {
  id: true;
  app_limit: number;
  user_limit: number;
  window_minutes: number;
  reservation_timeout_minutes: number;
  updated_at: string;
};

export type TestingOwner = {
  role: "owner-a" | "owner-b";
  email: string;
  id: string | null;
};

export type TestingRunManifest = {
  schemaVersion: 1;
  targetProjectRef: typeof TESTING_PROJECT_REF;
  runId: string;
  createdAt: string;
  state: "preparing" | "prepared" | "cleanup-required";
  owners: TestingOwner[];
  quotaBaseline: QuotaSnapshot;
  quotaCurrent: QuotaSnapshot;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requiredSslMode = "verify-full";
export const TESTING_ADMIN_DATABASE_ROLE = "phase11_testing_admin";
export const TESTING_ADMIN_DATABASE_CA = "/etc/ssl/certs/ca-certificates.crt";
const providerCredentialVariables = [
  "GROQ_API_KEY",
  "CLOUDFLARE_API_TOKEN",
  "OPENROUTER_API_KEY",
];

export function assertNoTestingAdminCredentials(env: Environment): void {
  const present = Object.keys(env).filter(
    (name) => name.startsWith("PHASE11_TESTING_ADMIN_") && Boolean(env[name]),
  );
  if (present.length > 0) {
    throw new Error("Testing administrative credentials must not be present in Playwright or application environments.");
  }
}

export function createTestingAppEnvironmentOverrides(env: Environment): Environment {
  const protectedNames = Object.keys(env).filter((name) =>
    /^(PHASE11_TESTING_ADMIN_|PHASE11_TESTING_COORDINATOR_|PHASE11_TESTING_OWNER_)/.test(name)
    || name === "PHASE11_TESTING_PROJECT_REF"
    || name === "PHASE11_TESTING_SUPABASE_URL",
  );
  return Object.fromEntries(protectedNames.map((name) => [name, ""]));
}

export function validateTestingDatabaseEnvironment(env: Environment): URL {
  if (env.PHASE11_TESTING_ADMIN_APPROVED !== "true") {
    throw new Error("Testing administration requires the explicit operator approval gate.");
  }
  if (env.AI_ENABLED !== "false") {
    throw new Error("Testing administration requires AI_ENABLED=false.");
  }
  if (providerCredentialVariables.some((name) => Boolean(env[name]))) {
    throw new Error("Provider credentials must be absent from the Testing administration process.");
  }
  if (env.PHASE11_TESTING_PROJECT_REF !== TESTING_PROJECT_REF
    || env.PHASE11_TESTING_SUPABASE_URL !== TESTING_SUPABASE_URL) {
    throw new Error("Testing administration is restricted to the exact approved Testing project and endpoint.");
  }
  if (Object.entries(env).some(([name, value]) =>
    /(?:^|_)PROD(?:UCTION)?(?:_|$)/i.test(name) && Boolean(value))) {
    throw new Error("Production configuration must not be present in the Testing admin process.");
  }

  const rawDatabaseUrl = env.PHASE11_TESTING_ADMIN_DATABASE_URL;
  if (!rawDatabaseUrl) {
    throw new Error("The separate Testing database-administrator credential is required.");
  }
  if (Object.entries(env).some(([name, value]) => /SERVICE_ROLE_KEY$/i.test(name) && Boolean(value))) {
    throw new Error("Testing administration must not receive application runtime service-role credentials.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(rawDatabaseUrl);
  } catch {
    throw new Error("The Testing database administrator URL is invalid.");
  }
  const sslMode = databaseUrl.searchParams.get("sslmode");
  const sslRootCertificate = env.PHASE11_TESTING_ADMIN_SSLROOTCERT;
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)
    || databaseUrl.hostname !== TESTING_DATABASE_HOST
    || databaseUrl.port !== "5432"
    || databaseUrl.pathname !== "/postgres"
    || decodeURIComponent(databaseUrl.username) !== TESTING_ADMIN_DATABASE_ROLE
    || !databaseUrl.password
    || sslMode !== requiredSslMode
    || sslRootCertificate !== TESTING_ADMIN_DATABASE_CA) {
    throw new Error("Database administration requires the exact TLS-protected Testing endpoint and the scoped administrator role.");
  }
  if ([...databaseUrl.searchParams].length !== 1
    || [...databaseUrl.searchParams.keys()].some((name) => name !== "sslmode")
    || databaseUrl.hash) {
    throw new Error("The Testing database URL contains unsupported connection options.");
  }

  return databaseUrl;
}

export function validateTestingAdminEnvironment(env: Environment): {
  authAdminKey: string;
  databaseUrl: URL;
} {
  const databaseUrl = validateTestingDatabaseEnvironment(env);
  const authAdminKey = env.PHASE11_TESTING_ADMIN_AUTH_KEY;
  if (!authAdminKey) {
    throw new Error("The separate Testing Auth-administrator credential is required for account and Storage administration.");
  }
  return { authAdminKey, databaseUrl };
}

export function createPsqlScript(databaseUrl: URL, sql: string): string {
  const uri = new URL(databaseUrl.toString());
  uri.searchParams.set("sslrootcert", TESTING_ADMIN_DATABASE_CA);
  return `\\connect '${uri.toString()}'\n${sql}\n`;
}

export function createTestingRunManifest(
  runId: string,
  quotaSnapshot: QuotaSnapshot,
  createdAt = new Date().toISOString(),
): TestingRunManifest {
  if (!uuidPattern.test(runId)) throw new Error("The Testing run ID must be a UUID.");
  assertQuotaSnapshot(quotaSnapshot);
  if (!Number.isFinite(Date.parse(createdAt)) || new Date(createdAt).toISOString() !== createdAt) {
    throw new Error("The Testing run creation timestamp must be a canonical ISO date.");
  }
  const prefix = `phase11-${runId}`;
  return {
    schemaVersion: 1,
    targetProjectRef: TESTING_PROJECT_REF,
    runId,
    createdAt,
    state: "preparing",
    owners: [
      { role: "owner-a", email: `${prefix}-owner-a@example.test`, id: null },
      { role: "owner-b", email: `${prefix}-owner-b@example.test`, id: null },
    ],
    quotaBaseline: { ...quotaSnapshot },
    quotaCurrent: { ...quotaSnapshot },
  };
}

export function validateTestingRunManifest(value: unknown): TestingRunManifest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("The Testing run manifest is invalid.");
  }
  const manifest = value as Partial<TestingRunManifest>;
  if (!hasOnlyKeys(manifest, ["schemaVersion", "targetProjectRef", "runId", "createdAt", "state", "owners", "quotaBaseline", "quotaCurrent"])
    || manifest.schemaVersion !== 1
    || manifest.targetProjectRef !== TESTING_PROJECT_REF
    || typeof manifest.runId !== "string"
    || !uuidPattern.test(manifest.runId)
    || typeof manifest.createdAt !== "string"
    || !Number.isFinite(Date.parse(manifest.createdAt))
    || new Date(manifest.createdAt).toISOString() !== manifest.createdAt
    || !["preparing", "prepared", "cleanup-required"].includes(String(manifest.state))
    || !Array.isArray(manifest.owners)
    || manifest.owners.length !== 2) {
    throw new Error("The Testing run manifest does not match the approved run format.");
  }
  assertQuotaSnapshot(manifest.quotaBaseline);
  assertQuotaSnapshot(manifest.quotaCurrent);
  const expectedOwners = createTestingRunManifest(manifest.runId, manifest.quotaBaseline, manifest.createdAt).owners;
  for (const [index, owner] of manifest.owners.entries()) {
    const expected = expectedOwners[index];
    if (typeof owner !== "object" || owner === null || !hasOnlyKeys(owner, ["role", "email", "id"])
      || owner.role !== expected.role
      || owner.email !== expected.email
      || (owner.id !== null && (typeof owner.id !== "string" || !uuidPattern.test(owner.id)))) {
      throw new Error("The Testing run manifest contains an unexpected synthetic owner identity.");
    }
  }
  return manifest as TestingRunManifest;
}

export function resolveTestingCleanupOwner(
  user: { id: string; email: string; run_id: string | null },
  manifest: TestingRunManifest,
): TestingOwner {
  const owner = manifest.owners.find((candidate) => candidate.email === user.email);
  if (!owner
    || user.run_id !== manifest.runId
    || !uuidPattern.test(user.id)
    || (owner.id !== null && owner.id !== user.id)) {
    throw new Error("Cleanup identity does not match this run's exact synthetic owner manifest.");
  }
  owner.id = user.id;
  return owner;
}

export function assertTestingStoragePath(
  ownerId: string,
  name: string,
  manifest: TestingRunManifest,
): void {
  if (!manifest.owners.some((owner) => owner.id === ownerId)
    || !name.startsWith(`${ownerId}/`)
    || name.includes("..")) {
    throw new Error("Storage cleanup path does not match an exact synthetic owner prefix.");
  }
}

export function sameTestingQuota(left: QuotaSnapshot, right: QuotaSnapshot): boolean {
  return left.id === right.id
    && left.app_limit === right.app_limit
    && left.user_limit === right.user_limit
    && left.window_minutes === right.window_minutes
    && left.reservation_timeout_minutes === right.reservation_timeout_minutes
    && left.updated_at === right.updated_at;
}

function hasOnlyKeys(value: object, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function assertQuotaSnapshot(value: unknown): asserts value is QuotaSnapshot {
  const fields: Array<keyof QuotaSnapshot> = [
    "id",
    "app_limit",
    "user_limit",
    "window_minutes",
    "reservation_timeout_minutes",
    "updated_at",
  ];
  if (typeof value !== "object" || value === null || Array.isArray(value)
    || !hasOnlyKeys(value, fields)
    || (value as Record<string, unknown>).id !== true
    || ["app_limit", "user_limit", "window_minutes", "reservation_timeout_minutes"]
      .some((field) => !Number.isSafeInteger((value as Record<string, unknown>)[field])
        || Number((value as Record<string, unknown>)[field]) < 1)
    || typeof (value as Record<string, unknown>).updated_at !== "string"
    || !Number.isFinite(Date.parse((value as Record<string, unknown>).updated_at as string))) {
    throw new Error("The quota snapshot must contain the complete quota row with valid limits and timestamp.");
  }
}
