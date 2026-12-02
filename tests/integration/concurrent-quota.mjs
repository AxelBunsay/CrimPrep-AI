import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = createRequire(import.meta.url)("@next/env");
loadEnvConfig(process.cwd());

const EXPECTED_REF = "wuotozejmcgnqclsdufx";
const testUrl = process.env.PHASE7_TEST_SUPABASE_URL;
const serviceKey = process.env.PHASE7_TEST_SERVICE_ROLE_KEY;

function stop(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

if (process.env.NODE_ENV === "production") stop("Refusing integration runner in production mode.");
if (process.env.AI_ENABLED !== "false") stop("Set AI_ENABLED=false before running database integration tests.");
if (!testUrl || !serviceKey) stop("Missing PHASE7_TEST_SUPABASE_URL or PHASE7_TEST_SERVICE_ROLE_KEY.");

let parsedUrl;
try {
  parsedUrl = new URL(testUrl);
} catch {
  stop("PHASE7_TEST_SUPABASE_URL is invalid.");
}
if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== `${EXPECTED_REF}.supabase.co`) {
  stop("Refusing connection: Supabase URL does not match the authorized CrimPrep-AI-Testing project ref.");
}

const admin = createClient(testUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
const clients = [];
const createdUserIds = [];
const createdSessionIds = [];
const temporaryCredentials = new Set([serviceKey, testUrl]);
const runTag = `phase7-${Date.now()}-${randomUUID()}`;
let priorQuota = null;

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function client() {
  const instance = createClient(testUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  clients.push(instance);
  return instance;
}

async function createOwner(label) {
  const email = `${runTag}-${label}@example.test`;
  const password = randomBytes(24).toString("hex");
  temporaryCredentials.add(email);
  temporaryCredentials.add(password);
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) {
    const detail = error instanceof Error ? error.message : "Supabase returned no user.";
    throw new Error(`Could not create an isolated integration-test user: ${detail}`);
  }
  createdUserIds.push(data.user.id);
  return data.user.id;
}

async function createJob(ownerId, label, duplicateKey = `${runTag}-${label}`) {
  const { data: session, error: sessionError } = await admin.from("review_sessions").insert({
    owner_id: ownerId,
    title: `${runTag} ${label}`,
    status: "saved",
    format: "quiz",
    objective_types: ["multiple_choice"],
    objective_count: 1,
    essay_count: 0,
    difficulty: "easy",
    timed: false,
    language: "english",
    coverage_summary: "Synthetic quota integration fixture",
  }).select("id").single();
  if (sessionError || !session) throw new Error("Could not create an isolated review-session fixture.");
  createdSessionIds.push(session.id);

  const { data: jobId, error: jobError } = await admin.rpc("create_ai_generation_job", {
    p_owner: ownerId,
    p_review_session_id: session.id,
    p_format: "quiz",
    p_objective_count: 1,
    p_essay_count: 0,
    p_difficulty: "easy",
    p_language: "english",
    p_source_fingerprint: `${runTag}-source-${label}`,
    p_configuration_fingerprint: `${runTag}-config-${label}`,
    p_allowed_source_chunk_ids: [],
    p_duplicate_request_key: duplicateKey,
  });
  if (jobError || !jobId) throw new Error("Could not create a generation-job fixture.");
  return { id: jobId, ownerId };
}

async function reserve(job) {
  const { data, error } = await client().rpc("reserve_ai_quota", { p_owner: job.ownerId, p_job_id: job.id });
  if (error) throw new Error("Quota reservation RPC failed.");
  const row = Array.isArray(data) ? data[0] : data;
  return { allowed: row?.allowed === true, attemptId: row?.reservation_attempt_id };
}

async function setQuota(appLimit, userLimit) {
  const { error } = await admin.from("ai_quota_config").update({ app_limit: appLimit, user_limit: userLimit, window_minutes: 60, reservation_timeout_minutes: 10 }).eq("id", true);
  if (error) throw new Error("Could not set isolated test quota limits.");
}

async function countedUsage() {
  const { count, error } = await admin.from("ai_usage_logs").select("id", { count: "exact", head: true }).in("status", ["reserved", "settled", "failed"]).gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  if (error || count === null) throw new Error("Could not count current quota-window usage.");
  return count;
}

async function recordAttempt(job, reservationId, attemptId, status, provider = "phase7-test-mock", model = "synthetic-v1", units = 1) {
  const { data, error } = await admin.rpc("record_ai_provider_attempt", {
    p_owner: job.ownerId,
    p_job_id: job.id,
    p_reservation_attempt_id: reservationId,
    p_attempt_id: attemptId,
    p_provider: provider,
    p_model: model,
    p_status: status,
    p_usage_units: units,
    p_usage_unit: "test_request",
  });
  if (error) throw new Error("Provider-attempt RPC failed.");
  return data === true;
}

async function settle(job, reservationId, status) {
  const { data, error } = await admin.rpc("settle_ai_usage", {
    p_owner: job.ownerId,
    p_job_id: job.id,
    p_attempt_id: reservationId,
    p_provider: "phase7-test-mock",
    p_model: "synthetic-v1",
    p_status: status,
    p_usage_units: 1,
    p_usage_unit: "generation_request",
  });
  if (error) throw new Error(`Reservation settlement RPC failed: ${error.message}`);
  return data === true;
}

try {
  const { data: quota, error: quotaReadError } = await admin.from("ai_quota_config").select("app_limit,user_limit,window_minutes,reservation_timeout_minutes").eq("id", true).single();
  if (quotaReadError || !quota) throw new Error("Could not read quota configuration.");
  priorQuota = quota;

  const perUserOwner = await createOwner("per-user");
  const perUserJobs = await Promise.all(Array.from({ length: 3 }, (_, index) => createJob(perUserOwner, `per-user-${index}`)));
  const initialCount = await countedUsage();
  await setQuota(initialCount + 100, 2);
  const perUserResults = await Promise.all(perUserJobs.map(reserve));
  assert(perUserResults.filter((item) => item.allowed).length === 2, "per-user quota allows exactly two concurrent reservations");
  console.log("PASS concurrent per-user quota: 2 allowed, 1 denied");

  const users = await Promise.all(Array.from({ length: 5 }, (_, index) => createOwner(`global-${index}`)));
  const jobsByUser = await Promise.all(users.map((ownerId, userIndex) => Promise.all(Array.from({ length: 3 }, (_, jobIndex) => createJob(ownerId, `global-${userIndex}-${jobIndex}`)))));
  const baseline = await countedUsage();
  await setQuota(baseline + 7, 10);
  const globalJobs = jobsByUser.flat();
  const globalResults = await Promise.all(globalJobs.map(reserve));
  assert(globalResults.filter((item) => item.allowed).length === 7, "application-wide quota allows exactly seven simultaneous reservations");
  assert(users.every((ownerId) => globalResults.filter((item, index) => item.allowed && globalJobs[index].ownerId === ownerId).length <= 3), "per-owner caps remain independent during global contention");
  console.log("PASS concurrent application-wide quota: 7 allowed across 5 users");

  const duplicateOwner = users[0];
  const duplicateJob = await createJob(duplicateOwner, "duplicate-reservation");
  await setQuota((await countedUsage()) + 100, 20);
  const duplicateReservations = await Promise.all([reserve(duplicateJob), reserve(duplicateJob)]);
  assert(duplicateReservations.filter((item) => item.allowed).length === 1, "same job can have only one active reservation");
  const duplicateReservation = duplicateReservations.find((item) => item.allowed);
  if (!duplicateReservation?.attemptId) throw new Error("Allowed reservation did not return an ID.");
  console.log("PASS duplicate reservation race: exactly one reservation");

  const generationDuplicateKey = `${runTag}-concurrent-generation`;
  const duplicateJobCreates = await Promise.all([
    createJob(duplicateOwner, "generation-race-a", generationDuplicateKey).then((job) => job).catch(() => null),
    createJob(duplicateOwner, "generation-race-b", generationDuplicateKey).then((job) => job).catch(() => null),
  ]);
  assert(duplicateJobCreates.filter(Boolean).length === 1, "concurrent duplicate generation creates exactly one active job");
  console.log("PASS concurrent duplicate generation request");

  const attemptId = randomUUID();
  assert(await recordAttempt(duplicateJob, duplicateReservation.attemptId, attemptId, "attempted"), "first provider attempt is recorded");
  assert(await recordAttempt(duplicateJob, duplicateReservation.attemptId, attemptId, "settled", "phase7-test-mock", "synthetic-v1", 3), "same attempt settles with measured usage");
  const { data: attemptRows, error: attemptReadError } = await admin.from("ai_provider_usage").select("attempt_id,attempt_status,usage_units").eq("attempt_id", attemptId).eq("owner_id", duplicateOwner).eq("job_id", duplicateJob.id);
  if (attemptReadError) throw new Error("Could not inspect provider-attempt accounting.");
  assert(attemptRows?.length === 1 && attemptRows[0].attempt_status === "settled" && attemptRows[0].usage_units === 3, "provider attempt updates exactly one accounting row");
  assert(!(await recordAttempt(duplicateJob, duplicateReservation.attemptId, attemptId, "failed", "different-provider")), "conflicting attempt identifier is rejected");
  assert(await settle(duplicateJob, duplicateReservation.attemptId, "settled"), "reservation settles once");
  assert(!(await settle(duplicateJob, duplicateReservation.attemptId, "settled")), "double settlement is rejected");
  console.log("PASS provider usage and settlement: immutable attempt ID, measured units, no double settlement");

  await Promise.all(perUserResults.map((item, index) => item.allowed ? settle(perUserJobs[index], item.attemptId, "rejected") : Promise.resolve(false)));
  await Promise.all(globalResults.map((item, index) => item.allowed ? settle(globalJobs[index], item.attemptId, "rejected") : Promise.resolve(false)));

  let settledBaseline = await countedUsage();
  await setQuota(settledBaseline + 1, 100);
  const completedJob = await createJob(users[2], "completed-counts");
  const completedReservation = await reserve(completedJob);
  if (!completedReservation.allowed || !completedReservation.attemptId) throw new Error("Could not create settled quota fixture.");
  assert(await recordAttempt(completedJob, completedReservation.attemptId, randomUUID(), "attempted"), "dispatched completion fixture");
  assert(await settle(completedJob, completedReservation.attemptId, "settled"), "completed request settles");
  const afterCompleted = await createJob(users[2], "after-completed-limit");
  assert(!(await reserve(afterCompleted)).allowed, "settled requests remain counted in the quota window");

  settledBaseline = await countedUsage();
  await setQuota(settledBaseline + 1, 100);
  const failedJob = await createJob(users[3], "failed-counts");
  const failedReservation = await reserve(failedJob);
  if (!failedReservation.allowed || !failedReservation.attemptId) throw new Error("Could not create failed quota fixture.");
  assert(await recordAttempt(failedJob, failedReservation.attemptId, randomUUID(), "attempted"), "dispatched failed fixture");
  assert(await settle(failedJob, failedReservation.attemptId, "failed"), "failed request settles");
  const afterFailed = await createJob(users[3], "after-failed-limit");
  assert(!(await reserve(afterFailed)).allowed, "failed requests remain counted in the quota window");
  console.log("PASS settled and failed requests remain counted");

  await setQuota((await countedUsage()) + 4, 100);
  const expiryOwner = users[1];
  const undispatchedJob = await createJob(expiryOwner, "expired-undispatched");
  const undispatchedReservation = await reserve(undispatchedJob);
  if (!undispatchedReservation.allowed || !undispatchedReservation.attemptId) throw new Error("Could not reserve undispatched expiry fixture.");
  const past = new Date(Date.now() - 60_000).toISOString();
  const { error: expireError } = await admin.from("ai_usage_logs").update({ reserved_until: past }).eq("attempt_id", undispatchedReservation.attemptId);
  if (expireError) throw new Error("Could not expire suite-owned reservation fixture.");
  const triggerCleanupJob = await createJob(expiryOwner, "expiry-cleanup-trigger");
  const cleanupReservation = await reserve(triggerCleanupJob);
  if (!cleanupReservation.allowed) throw new Error("Expiry cleanup reservation unexpectedly denied.");
  const { data: expiredRow } = await admin.from("ai_usage_logs").select("status").eq("attempt_id", undispatchedReservation.attemptId).single();
  assert(expiredRow?.status === "abandoned", "expired undispatched reservation becomes abandoned");

  const dispatchedJob = await createJob(expiryOwner, "expired-dispatched");
  const dispatchedReservation = await reserve(dispatchedJob);
  if (!dispatchedReservation.allowed || !dispatchedReservation.attemptId) throw new Error("Could not reserve dispatched expiry fixture.");
  assert(await recordAttempt(dispatchedJob, dispatchedReservation.attemptId, randomUUID(), "attempted"), "provider dispatch marks reservation");
  const { error: dispatchedExpireError } = await admin.from("ai_usage_logs").update({ reserved_until: past }).eq("attempt_id", dispatchedReservation.attemptId);
  if (dispatchedExpireError) throw new Error("Could not expire dispatched test reservation.");
  const dispatchedCleanupJob = await createJob(expiryOwner, "dispatched-cleanup-trigger");
  const dispatchedCleanupReservation = await reserve(dispatchedCleanupJob);
  if (!dispatchedCleanupReservation.allowed) throw new Error("Dispatched expiry cleanup trigger reservation denied.");
  const { data: retainedRow } = await admin.from("ai_usage_logs").select("status,provider_usage").eq("attempt_id", dispatchedReservation.attemptId).single();
  assert(retainedRow?.status === "reserved" && retainedRow.provider_usage?.dispatched === true, "expired dispatched reservation remains counted");
  assert(await settle(dispatchedJob, dispatchedReservation.attemptId, "failed"), "dispatched reservation can settle failed after expiry");
  console.log("PASS expiry accounting: undispatched expires, dispatched remains counted and settles");
} catch (error) {
  let message = error instanceof Error ? error.message : "Unknown integration failure";
  for (const sensitiveValue of temporaryCredentials) {
    if (sensitiveValue) message = message.replaceAll(sensitiveValue, "[redacted]");
  }
  console.error(`FAIL Phase 7 concurrent quota integration: ${message}`);
  process.exitCode = 1;
} finally {
  if (priorQuota) {
    await admin.from("ai_quota_config").update(priorQuota).eq("id", true);
  }
  for (const ownerId of createdUserIds.reverse()) {
    await admin.auth.admin.deleteUser(ownerId);
  }
  for (const supabase of clients) await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
}
