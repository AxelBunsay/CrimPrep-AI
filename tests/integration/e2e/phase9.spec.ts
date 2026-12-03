import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

const expectedProjectRef = "wuotozejmcgnqclsdufx";
const testUrl = process.env.PHASE7_TEST_SUPABASE_URL ?? "";
const publishableKey = process.env.PHASE7_TEST_PUBLISHABLE_KEY ?? "";
const serviceRoleKey = process.env.PHASE7_TEST_SERVICE_ROLE_KEY ?? "";
const ownerEmail = process.env.PHASE7_OWNER_B_EMAIL ?? "";
const ownerPassword = process.env.PHASE7_OWNER_B_PASSWORD ?? "";
const runTag = `phase9-e2e-${Date.now()}-${randomUUID().slice(0, 8)}`;

const enabled = process.env.NODE_ENV !== "production"
  && process.env.AI_ENABLED === "false"
  && process.env.PHASE7_E2E_ENABLED === "true"
  && Boolean(publishableKey && serviceRoleKey && ownerEmail && ownerPassword)
  && (() => {
    try {
      const url = new URL(testUrl);
      return url.protocol === "https:" && url.hostname === `${expectedProjectRef}.supabase.co`;
    } catch {
      return false;
    }
  })();

type AttemptQuestion = {
  id: string;
  question_order: number;
  question_type: string;
  question_payload: Record<string, unknown>;
};

type QuotaConfig = {
  app_limit: number;
  user_limit: number;
  window_minutes: number;
  reservation_timeout_minutes: number;
};

let admin: SupabaseClient | null = null;
let ownerId = "";
let subjectId = "";
let subjectName = "";
let materialId = "";
let reviewSessionId = "";
let objectiveSubjectKey = "";
let firstRepetitionItemId = "";
let secondRepetitionItemId = "";
let concurrentEventAttemptId = "";
let concurrentEventQuestionId = "";
let savedQuota: QuotaConfig | null = null;
let quotaWasChanged = false;
const baselineIds = new Map<string, Set<string>>();
const createdMasterySnapshotIds = new Set<string>();

function testAdmin() {
  if (!admin) throw new Error("Phase 9 Testing project service client is unavailable.");
  return admin;
}

function independentAdminClient() {
  return createClient(testUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function failOnError(error: { message: string } | null, operation: string) {
  if (error) throw new Error(`${operation} failed: ${error.message}`);
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(ownerEmail);
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

async function snapshotBaseline(table: string) {
  let ids: string[];
  if (table === "difficulty_preferences") {
    const { data, error } = await testAdmin().from(table).select("owner_id").eq("owner_id", ownerId);
    failOnError(error, `Snapshot ${table} baseline`);
    ids = (data ?? []).map((row) => row.owner_id);
  } else {
    const { data, error } = await testAdmin().from(table).select("id").eq("owner_id", ownerId);
    failOnError(error, `Snapshot ${table} baseline`);
    ids = (data ?? []).map((row) => row.id);
  }
  baselineIds.set(table, new Set(ids));
  if (ids.length) throw new Error(`The designated Phase 9 owner is not isolated: ${table} already contains rows.`);
}

async function rememberRunMasterySnapshots() {
  const { data, error } = await testAdmin().from("mastery_snapshots")
    .select("id").eq("owner_id", ownerId);
  failOnError(error, "Track run-created mastery snapshots");
  const baseline = baselineIds.get("mastery_snapshots") ?? new Set<string>();
  for (const snapshot of data ?? []) {
    if (!baseline.has(snapshot.id)) createdMasterySnapshotIds.add(snapshot.id);
  }
}

async function raiseQuotaForFixture() {
  const { data: quota, error: quotaError } = await testAdmin().from("ai_quota_config")
    .select("app_limit,user_limit,window_minutes,reservation_timeout_minutes")
    .eq("id", true).single();
  failOnError(quotaError, "Read Testing quota configuration");
  if (!quota) throw new Error("Testing quota configuration is unavailable.");
  savedQuota = quota;

  const windowStart = new Date(Date.now() - quota.window_minutes * 60_000).toISOString();
  const [{ count: appCount, error: appCountError }, { count: userCount, error: userCountError }] = await Promise.all([
    testAdmin().from("ai_usage_logs").select("id", { count: "exact", head: true })
      .in("status", ["reserved", "settled", "failed"]).gte("created_at", windowStart),
    testAdmin().from("ai_usage_logs").select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId).in("status", ["reserved", "settled", "failed"]).gte("created_at", windowStart),
  ]);
  failOnError(appCountError, "Read current application quota usage");
  failOnError(userCountError, "Read current owner quota usage");

  const nextAppLimit = Math.max(quota.app_limit, (appCount ?? 0) + 10);
  const nextUserLimit = Math.max(quota.user_limit, (userCount ?? 0) + 10);
  if (nextAppLimit === quota.app_limit && nextUserLimit === quota.user_limit) return;

  const { error } = await testAdmin().from("ai_quota_config")
    .update({ app_limit: nextAppLimit, user_limit: nextUserLimit }).eq("id", true);
  failOnError(error, "Temporarily raise quota for the isolated deterministic fixture");
  quotaWasChanged = true;
}

async function createSyntheticSource(page: Page) {
  subjectName = `${runTag}-subject`;
  const materialTitle = `${runTag}-material`;
  const syntheticText = "Synthetic educational source for adaptive learning integration tests. This fictional material supports deterministic review generation and contains no official examination answers.";

  await page.goto("/subjects");
  await page.getByLabel("Subject name").fill(subjectName);
  await page.getByRole("button", { name: "Create subject" }).click();
  await expect(page.getByRole("status")).toContainText("Subject created", { timeout: 20_000 });

  const subject = await testAdmin().from("subjects").select("id")
    .eq("owner_id", ownerId).eq("name", subjectName).single();
  failOnError(subject.error, "Resolve the owner-created synthetic subject");
  if (!subject.data) throw new Error("The synthetic subject was not created through the application.");
  subjectId = subject.data.id;

  await page.goto("/library");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save material" }) });
  await form.locator('select[name="subjectId"]').selectOption(subjectId);
  await form.locator('select[name="materialType"]').selectOption("text");
  await form.locator('input[name="title"]').fill(materialTitle);
  await form.locator('textarea[name="description"]').fill(syntheticText);
  await form.getByRole("button", { name: "Save material" }).click();
  await expect(form.getByRole("status")).toContainText("Material saved", { timeout: 20_000 });

  const material = await testAdmin().from("materials").select("id")
    .eq("owner_id", ownerId).eq("title", materialTitle).single();
  failOnError(material.error, "Resolve the owner-created synthetic material");
  if (!material.data) throw new Error("The synthetic material was not created through the application.");
  materialId = material.data.id;
}

async function generateReview(page: Page) {
  const title = `${runTag}-quiz`;
  await page.goto("/review");
  await page.getByLabel(subjectName, { exact: true }).check();
  await page.locator("#materialId").selectOption(materialId);
  await page.getByLabel("Session title").fill(title);
  const quizFormat = page.locator('input[name="formatCard"][value="quiz"]');
  await page.locator("label").filter({ has: quizFormat }).click();
  await page.getByLabel("Multiple choice", { exact: true }).check();
  await page.locator("#objectiveCount").fill("5");
  await page.getByRole("button", { name: "Generate Review" }).click();
  await expect(page.getByRole("status")).toContainText("Review generated successfully", { timeout: 60_000 });

  const session = await testAdmin().from("review_sessions").select("id")
    .eq("owner_id", ownerId).eq("title", title).single();
  failOnError(session.error, "Resolve the unique generated review fixture");
  if (!session.data) throw new Error("The deterministic review fixture was not persisted.");
  reviewSessionId = session.data.id;

  const { data: jobs, error: jobError } = await testAdmin().from("ai_generation_jobs")
    .select("id,objective_count,essay_count,status")
    .eq("owner_id", ownerId).eq("review_session_id", reviewSessionId)
    .order("completed_at", { ascending: false }).limit(1);
  failOnError(jobError, "Verify generated review job");
  if (!jobs?.[0] || jobs[0].status !== "ready" || jobs[0].objective_count !== 5 || jobs[0].essay_count !== 0) {
    throw new Error("The generated review does not contain the expected five objective-only questions.");
  }
  const { data: questions, error: questionError } = await testAdmin().from("generated_questions")
    .select("id,question_type").eq("owner_id", ownerId).eq("job_id", jobs[0].id);
  failOnError(questionError, "Verify generated synthetic questions");
  if (questions?.length !== 5 || questions.some((question) => question.question_type !== "multiple_choice")) {
    throw new Error("The deterministic fixture did not produce five multiple-choice questions.");
  }
}

async function createAnsweredAttempt(page: Page) {
  if (!reviewSessionId) throw new Error("Phase 9 review fixture has not been generated.");
  await page.goto(`/review/${reviewSessionId}`);
  await page.getByRole("button", { name: "Start Learning Mode" }).click();
  await expect(page).toHaveURL(/\/assessments\/[0-9a-f-]+$/, { timeout: 20_000 });
  const attemptId = new URL(page.url()).pathname.split("/")[2];

  const { data: questions, error: questionError } = await testAdmin().from("assessment_attempt_questions")
    .select("id,question_order,question_type,question_payload")
    .eq("attempt_id", attemptId).eq("owner_id", ownerId).order("question_order");
  failOnError(questionError, "Read the run-created assessment questions");
  if (!questions || questions.length !== 5) throw new Error("The run-created attempt is missing objective questions.");

  let incorrectQuestionId = "";
  for (const question of questions as AttemptQuestion[]) {
    const { data: answerKey, error: answerKeyError } = await testAdmin().from("assessment_attempt_answer_keys")
      .select("answer_payload").eq("attempt_question_id", question.id).single();
    failOnError(answerKeyError, "Read the protected answer key for the synthetic test");
    const payload = answerKey?.answer_payload;
    const options = question.question_payload.options;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)
      || typeof payload.correctAnswer !== "string" || !Array.isArray(options)) {
      throw new Error("A synthetic question is missing valid protected answer data.");
    }
    const correctAnswer = payload.correctAnswer;
    const isIncorrect = question.question_order === 1;
    const answer = isIncorrect
      ? options.find((option): option is string => typeof option === "string" && option !== correctAnswer)
      : options.find((option): option is string => option === correctAnswer);
    if (!answer) throw new Error("The synthetic question has no valid answer option.");
    if (isIncorrect) incorrectQuestionId = question.id;

    if (question.question_order > 1) {
      await page.getByRole("button", { name: new RegExp(`^Question ${question.question_order}\\b`) }).click();
    }
    await page.getByRole("radio", { name: answer, exact: true }).check();
    await expect(page.getByRole("status").filter({
      hasText: /Correct|Not quite|Answer saved|Response saved/,
    }).first()).toBeVisible({ timeout: 15_000 });
  }

  await page.getByRole("button", { name: /^Question 5\b/ }).click();
  await expect(page.getByRole("button", { name: "Save response" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Submit assessment" }).click();
  await expect(page.getByRole("dialog", { name: "Submit this assessment?" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm submission" }).click();

  await expect(page).toHaveURL(new RegExp(`/assessments/${attemptId}/results(?:\\?.*)?$`), { timeout: 30_000 });
  await expect.poll(async () => {
    const { data, error } = await testAdmin().from("assessment_attempts")
      .select("status").eq("id", attemptId).eq("owner_id", ownerId).single();
    failOnError(error, "Verify finalized synthetic assessment");
    return data?.status;
  }, { timeout: 30_000 }).toBe("submitted");
  await expect.poll(async () => {
    const { count, error } = await testAdmin().from("learning_events")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId).eq("assessment_attempt_id", attemptId);
    failOnError(error, "Verify automatic objective-event materialization");
    return count;
  }, { timeout: 30_000 }).toBe((questions ?? []).filter((question) => question.question_type !== "essay").length);

  return {
    attemptId,
    questions: questions as AttemptQuestion[],
    incorrectQuestionId,
  };
}

async function independentRpc(
  name: string,
  args: Record<string, unknown>,
) {
  const client = independentAdminClient();
  const { data, error } = await client.rpc(name, args);
  failOnError(error, `Independent RPC ${name}`);
  if (!data || typeof data !== "object") throw new Error(`${name} returned no result.`);
  return data as Record<string, unknown>;
}

async function cleanupRunFixtures() {
  const client = testAdmin();
  try {
    if (ownerId) {
    const snapshotBaseline = baselineIds.get("mastery_snapshots") ?? new Set<string>();
    const { data: snapshotRows, error: snapshotError } = await client.from("mastery_snapshots")
      .select("id").eq("owner_id", ownerId);
    failOnError(snapshotError, "Find only this run's mastery snapshots");
    const snapshotIds = new Set([
      ...createdMasterySnapshotIds,
      ...(snapshotRows ?? []).map((row) => row.id).filter((id) => !snapshotBaseline.has(id)),
    ]);
    if (snapshotIds.size) {
      const { error } = await client.from("mastery_snapshots").delete()
        .eq("owner_id", ownerId).in("id", [...snapshotIds]);
      failOnError(error, "Delete only mastery snapshots created after the isolated test baseline");
    }

    const { data: sessions, error: sessionError } = await client.from("review_sessions")
      .select("id").eq("owner_id", ownerId).like("title", `${runTag}%`);
    failOnError(sessionError, "Find only this run's synthetic review sessions");
    const sessionIds = (sessions ?? []).map((row) => row.id);

    const { data: attempts, error: attemptError } = sessionIds.length
      ? await client.from("assessment_attempts").select("id")
        .eq("owner_id", ownerId).in("review_session_id", sessionIds)
      : { data: [], error: null };
    failOnError(attemptError, "Find only this run's synthetic attempts");
    const attemptIds = (attempts ?? []).map((row) => row.id);
    const { data: questions, error: questionsError } = attemptIds.length
      ? await client.from("assessment_attempt_questions").select("id")
        .eq("owner_id", ownerId).in("attempt_id", attemptIds)
      : { data: [], error: null };
    failOnError(questionsError, "Find only this run's synthetic attempt questions");
    const questionIds = (questions ?? []).map((row) => row.id);

    if (attemptIds.length) {
      const { error } = await client.from("learning_events").delete()
        .eq("owner_id", ownerId).in("assessment_attempt_id", attemptIds);
      failOnError(error, "Delete only this run's learning events");
    }
    if (questionIds.length) {
      const { error } = await client.from("spaced_repetition_items").delete()
        .eq("owner_id", ownerId).in("source_attempt_question_id", questionIds);
      failOnError(error, "Delete only this run's spaced-repetition items");
    }

    const recommendationBaseline = baselineIds.get("smart_review_recommendations") ?? new Set<string>();
    const { data: recommendations, error: recommendationError } = await client
      .from("smart_review_recommendations").select("id").eq("owner_id", ownerId);
    failOnError(recommendationError, "Find only this run's Smart Review recommendations");
    const runRecommendationIds = (recommendations ?? [])
      .map((recommendation) => recommendation.id)
      .filter((id) => !recommendationBaseline.has(id));
    if (runRecommendationIds.length) {
      const { error } = await client.from("smart_review_recommendations").delete()
        .eq("owner_id", ownerId).in("id", runRecommendationIds);
      failOnError(error, "Delete only Smart Review recommendations created after the isolated test baseline");
    }

    const { data: plans, error: planError } = await client.from("study_plans").select("id")
      .eq("owner_id", ownerId).contains("priority_subject_ids", [subjectId]);
    failOnError(planError, "Find this run's study plan");
    const runPlanIds = (plans ?? []).map((row) => row.id);
    if (runPlanIds.length) {
      const { error } = await client.from("study_plans").delete()
        .eq("owner_id", ownerId).in("id", runPlanIds);
      failOnError(error, "Delete only this run's study plan and its days");
    }

    const prefBaseline = baselineIds.get("difficulty_preferences") ?? new Set<string>();
    if (!prefBaseline.has(ownerId)) {
      const { error } = await client.from("difficulty_preferences").delete().eq("owner_id", ownerId);
      failOnError(error, "Delete only the difficulty preference created for this run");
    }

    if (attemptIds.length) {
      const { error } = await client.from("assessment_attempts").delete()
        .eq("owner_id", ownerId).in("id", attemptIds);
      failOnError(error, "Delete only this run's assessment attempts");
    }

    const { data: jobs, error: jobsError } = sessionIds.length
      ? await client.from("ai_generation_jobs").select("id")
        .eq("owner_id", ownerId).in("review_session_id", sessionIds)
      : { data: [], error: null };
    failOnError(jobsError, "Find this run's generation jobs");
    const jobIds = (jobs ?? []).map((row) => row.id);
    if (jobIds.length) {
      for (const table of ["ai_provider_usage", "ai_usage_logs", "ai_cache"] as const) {
        const { error } = await client.from(table).delete().eq("owner_id", ownerId).in("job_id", jobIds);
        failOnError(error, `Delete only this run's ${table} rows`);
      }
    }
    if (sessionIds.length) {
      const { error } = await client.from("review_sessions").delete()
        .eq("owner_id", ownerId).in("id", sessionIds);
      failOnError(error, "Delete only this run's synthetic review sessions");
    }

    const { data: materials, error: materialError } = await client.from("materials")
      .select("id").eq("owner_id", ownerId).like("title", `${runTag}%`);
    failOnError(materialError, "Find only this run's synthetic materials");
    const materialIds = (materials ?? []).map((row) => row.id);
    if (materialIds.length) {
      for (const table of ["material_chunks", "user_material_tos_mappings"] as const) {
        const { error } = await client.from(table).delete()
          .eq("owner_id", ownerId).in("material_id", materialIds);
        failOnError(error, `Delete only this run's ${table} rows`);
      }
      const { error } = await client.from("materials").delete()
        .eq("owner_id", ownerId).in("id", materialIds);
      failOnError(error, "Delete only this run's synthetic materials");
    }

    const { data: subjects, error: subjectError } = await client.from("subjects")
      .select("id").eq("owner_id", ownerId).like("name", `${runTag}%`);
    failOnError(subjectError, "Find only this run's synthetic subjects");
    const subjectIds = (subjects ?? []).map((row) => row.id);
    if (subjectIds.length) {
      const { error } = await client.from("subjects").delete()
        .eq("owner_id", ownerId).in("id", subjectIds);
      failOnError(error, "Delete only this run's synthetic subjects");
    }
    }
  } finally {
    if (savedQuota && quotaWasChanged) {
      const { error } = await client.from("ai_quota_config").update(savedQuota).eq("id", true);
      failOnError(error, "Restore the original Testing quota configuration");
      quotaWasChanged = false;
    }
  }
}

test.describe("Phase 9 adaptive learning integration", () => {
  test.skip(!enabled, "Requires the isolated Testing project, designated owner B, and AI disabled.");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    admin = createClient(testUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: users, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    failOnError(error, "Resolve the designated synthetic test owner");
    ownerId = users?.users.find((user) => user.email?.toLowerCase() === ownerEmail.toLowerCase())?.id ?? "";
    if (!ownerId) throw new Error("The configured Phase 9 synthetic owner is unavailable.");

    for (const table of [
      "learning_events", "mastery_snapshots", "difficulty_preferences",
      "spaced_repetition_items", "smart_review_recommendations",
      "study_plans", "study_plan_days",
    ]) await snapshotBaseline(table);

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await login(page);
      await raiseQuotaForFixture();
      await createSyntheticSource(page);
      await generateReview(page);
    } finally {
      await context.close();
    }
  });

  test.afterAll(async () => {
    if (admin) await cleanupRunFixtures();
  });

  test("finalized objective attempts progress mastery and populate historical charts", async ({ page }) => {
    test.setTimeout(240_000);
    await login(page);

    const first = await createAnsweredAttempt(page);
    const firstEventCount = await testAdmin().from("learning_events")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId).eq("assessment_attempt_id", first.attemptId);
    failOnError(firstEventCount.error, "Read first finalized attempt events");
    await rememberRunMasterySnapshots();
    expect(firstEventCount.count).toBe(5);

    const firstSnapshot = await testAdmin().from("mastery_snapshots")
      .select("attempted_count,calculated_at").eq("owner_id", ownerId).eq("subject_key", "overall")
      .order("calculated_at", { ascending: false }).limit(1).single();
    failOnError(firstSnapshot.error, "Read first mastery snapshot");
    expect(firstSnapshot.data?.attempted_count).toBe(5);

    const firstItem = await testAdmin().from("spaced_repetition_items")
      .select("id").eq("owner_id", ownerId).eq("source_attempt_question_id", first.incorrectQuestionId).single();
    failOnError(firstItem.error, "Resolve the first run-created repetition item");
    firstRepetitionItemId = firstItem.data?.id ?? "";
    if (!firstRepetitionItemId) throw new Error("The incorrect finalized answer did not create a repetition item.");

    const second = await createAnsweredAttempt(page);
    const secondEventCount = await testAdmin().from("learning_events")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId).eq("assessment_attempt_id", second.attemptId);
    failOnError(secondEventCount.error, "Read second finalized attempt events");
    await rememberRunMasterySnapshots();
    expect(secondEventCount.count).toBe(5);

    const snapshots = await testAdmin().from("mastery_snapshots")
      .select("attempted_count,calculated_at").eq("owner_id", ownerId).eq("subject_key", "overall")
      .order("calculated_at", { ascending: false }).limit(2);
    failOnError(snapshots.error, "Read mastery progression snapshots");
    expect(snapshots.data).toHaveLength(2);
    expect(snapshots.data?.[0].attempted_count).toBeGreaterThan(snapshots.data?.[1].attempted_count ?? 0);
    expect(snapshots.data?.[0].attempted_count).toBe(10);

    const secondItem = await testAdmin().from("spaced_repetition_items")
      .select("id").eq("owner_id", ownerId).eq("source_attempt_question_id", second.incorrectQuestionId).single();
    failOnError(secondItem.error, "Resolve the second run-created repetition item");
    secondRepetitionItemId = secondItem.data?.id ?? "";
    if (!secondRepetitionItemId) throw new Error("The second incorrect answer did not create a repetition item.");

    const { data: event, error: eventError } = await testAdmin().from("learning_events")
      .select("subject_key").eq("owner_id", ownerId).eq("assessment_attempt_id", first.attemptId).limit(1).single();
    failOnError(eventError, "Resolve the synthetic objective subject key");
    if (!event) throw new Error("The finalized objective event is missing its subject key.");
    objectiveSubjectKey = event.subject_key ?? "";
    if (!objectiveSubjectKey) throw new Error("The finalized objective event has no subject key.");
    concurrentEventAttemptId = second.attemptId;
    concurrentEventQuestionId = second.questions[0].id;

    await page.goto("/analytics");
    await expect(page.getByRole("heading", { name: "Learning analytics" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Historical objective accuracy" })).toBeVisible();
    await expect(page.locator(".recharts-surface").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Subject-level performance" })).toBeVisible();
  });

  test("independent concurrent learning-event RPCs deduplicate the same finalized answer", async () => {
    expect(concurrentEventAttemptId).toBeTruthy();
    expect(concurrentEventQuestionId).toBeTruthy();
    const existing = await testAdmin().from("learning_events").select("id")
      .eq("owner_id", ownerId).eq("assessment_attempt_id", concurrentEventAttemptId)
      .eq("attempt_question_id", concurrentEventQuestionId).single();
    failOnError(existing.error, "Resolve the run-created learning event before concurrency validation");
    if (!existing.data) throw new Error("The run-created learning event is missing before concurrency validation.");
    const { error: deleteError } = await testAdmin().from("learning_events").delete()
      .eq("owner_id", ownerId).eq("id", existing.data.id);
    failOnError(deleteError, "Reset only the run-created event for concurrent idempotency validation");

    const results = await Promise.all(Array.from({ length: 8 }, () => independentRpc(
      "record_phase9_objective_event",
      {
        p_owner_id: ownerId,
        p_attempt_id: concurrentEventAttemptId,
        p_attempt_question_id: concurrentEventQuestionId,
      },
    )));
    expect(results.every((result) => result.ok === true)).toBe(true);
    expect(results.filter((result) => result.duplicatePrevented === false)).toHaveLength(1);
    expect(results.filter((result) => result.duplicatePrevented === true)).toHaveLength(7);

    const { data, error } = await testAdmin().from("learning_events").select("id")
      .eq("owner_id", ownerId).eq("assessment_attempt_id", concurrentEventAttemptId)
      .eq("attempt_question_id", concurrentEventQuestionId);
    failOnError(error, "Verify concurrent event materialization");
    expect(data).toHaveLength(1);
  });

  test("concurrent Smart Review refresh and repetition completion are retry-safe", async ({ page }) => {
    expect(firstRepetitionItemId).toBeTruthy();
    const { error: dueError } = await testAdmin().from("spaced_repetition_items")
      .update({ due_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("owner_id", ownerId).eq("id", firstRepetitionItemId);
    failOnError(dueError, "Make only this run's repetition item overdue");

    const authorizations = await Promise.all(Array.from({ length: 8 }, () => independentRpc(
      "authorize_phase9_repetition",
      { p_owner_id: ownerId, p_item_id: firstRepetitionItemId },
    )));
    expect(authorizations.every((result) => result.ok === true)).toBe(true);
    const requestKeys = authorizations.map((result) => result.requestKey);
    expect(new Set(requestKeys).size).toBe(1);
    const requestKey = requestKeys[0];
    if (typeof requestKey !== "string") throw new Error("Concurrent authorization did not return a server cycle key.");

    const refreshes = await Promise.all(Array.from({ length: 6 }, () => independentRpc(
      "refresh_phase9_smart_review",
      { p_owner_id: ownerId },
    )));
    expect(refreshes.every((result) => result.ok === true)).toBe(true);
    const { data: recommendation, error: recommendationError } = await testAdmin()
      .from("smart_review_recommendations").select("id,reason,status")
      .eq("owner_id", ownerId).eq("subject_key", objectiveSubjectKey)
      .like("reason", "%genuinely overdue%").eq("status", "pending").single();
    failOnError(recommendationError, "Verify the due repetition Smart Review recommendation");
    if (!recommendation) throw new Error("The overdue Smart Review recommendation was not created.");
    expect(recommendation.reason).toContain("genuinely overdue");

    await login(page);
    await page.goto("/analytics");
    await expect(page.getByRole("heading", { name: "Smart Review" })).toBeVisible();
    await expect(page.getByText("Prioritized because this repetition item is genuinely overdue.", { exact: true })).toBeVisible();

    const completions = await Promise.all(Array.from({ length: 8 }, () => independentRpc(
      "complete_phase9_repetition",
      {
        p_owner_id: ownerId,
        p_item_id: firstRepetitionItemId,
        p_outcome: "good",
        p_request_key: requestKey,
      },
    )));
    expect(completions.every((result) => result.ok === true)).toBe(true);
    expect(completions.filter((result) => result.alreadyApplied === false)).toHaveLength(1);
    expect(completions.filter((result) => result.alreadyApplied === true)).toHaveLength(7);

    const conflict = await independentRpc("complete_phase9_repetition", {
      p_owner_id: ownerId,
      p_item_id: firstRepetitionItemId,
      p_outcome: "hard",
      p_request_key: requestKey,
    });
    expect(conflict.error).toBe("conflicting_repetition_outcome");

    const { data: item, error: itemError } = await testAdmin().from("spaced_repetition_items")
      .select("interval_index,due_at,last_outcome,completed_at")
      .eq("owner_id", ownerId).eq("id", firstRepetitionItemId).single();
    failOnError(itemError, "Verify concurrent repetition completion state");
    if (!item) throw new Error("The repetition item disappeared after concurrent completion.");
    expect(item.interval_index).toBe(1);
    expect(item.last_outcome).toBe("good");
    expect(item.completed_at).toBeNull();
    expect(new Date(item.due_at).getTime()).toBeGreaterThan(Date.now());

    const afterCompletion = await independentRpc("refresh_phase9_smart_review", { p_owner_id: ownerId });
    expect(afterCompletion.ok).toBe(true);
    const { data: dismissed, error: dismissedError } = await testAdmin()
      .from("smart_review_recommendations").select("status")
      .eq("owner_id", ownerId).eq("id", recommendation.id).single();
    failOnError(dismissedError, "Verify outdated overdue recommendation cleanup");
    if (!dismissed) throw new Error("The Smart Review recommendation disappeared unexpectedly.");
    expect(dismissed.status).toBe("dismissed");
  });

  test("student difficulty override persists without changing the recommendation", async ({ page }) => {
    await login(page);
    await page.goto("/analytics");
    const { data: before, error: beforeError } = await testAdmin().from("difficulty_preferences")
      .select("recommended_difficulty,override_difficulty").eq("owner_id", ownerId).single();
    failOnError(beforeError, "Read the generated difficulty recommendation");

    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save override" }) });
    await form.locator('select[name="difficulty"]').selectOption("hard");
    await form.getByRole("button", { name: "Save override" }).click();
    await expect(form.getByRole("status")).toContainText("Difficulty override saved.", { timeout: 15_000 });

    const { data: after, error: afterError } = await testAdmin().from("difficulty_preferences")
      .select("recommended_difficulty,override_difficulty").eq("owner_id", ownerId).single();
    failOnError(afterError, "Verify owner-scoped difficulty override");
    expect(after?.override_difficulty).toBe("hard");
    expect(after?.recommended_difficulty).toBe(before?.recommended_difficulty);
  });

  test("spaced repetition can be completed through the analytics UI", async ({ page }) => {
    expect(secondRepetitionItemId).toBeTruthy();
    const { error } = await testAdmin().from("spaced_repetition_items")
      .update({ due_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("owner_id", ownerId).eq("id", secondRepetitionItemId);
    failOnError(error, "Make only the second run-created repetition item due");

    await login(page);
    await page.goto("/analytics");
    const form = page.locator("form").filter({
      has: page.locator(`input[name="itemId"][value="${secondRepetitionItemId}"]`),
    });
    await form.locator('select[name="outcome"]').selectOption("good");
    await form.getByRole("button", { name: "Complete review" }).click();
    await expect(form.getByRole("status")).toContainText("Review rescheduled.", { timeout: 15_000 });

    await expect.poll(async () => {
      const { data, error: readError } = await testAdmin().from("spaced_repetition_items")
        .select("interval_index,due_at").eq("owner_id", ownerId).eq("id", secondRepetitionItemId).single();
      failOnError(readError, "Verify UI repetition completion");
      return data?.interval_index === 1 && new Date(data.due_at).getTime() > Date.now();
    }, { timeout: 15_000 }).toBe(true);
  });

  test("study-plan priorities, concurrent collisions, completion, and rescheduling work", async ({ page }) => {
    await login(page);
    await page.goto("/analytics");
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save study plan" }) });
    await page.getByLabel(subjectName, { exact: true }).check();
    await form.getByRole("button", { name: "Save study plan" }).click();
    await expect(form.getByRole("status")).toContainText("Study plan saved.", { timeout: 15_000 });

    const { data: plan, error: planError } = await testAdmin().from("study_plans")
      .select("id,priority_subject_ids").eq("owner_id", ownerId).single();
    failOnError(planError, "Verify persisted subject priorities");
    if (!plan) throw new Error("The study plan was not persisted.");
    expect(plan.priority_subject_ids).toContain(subjectId);

    const { data: days, error: daysError } = await testAdmin().from("study_plan_days")
      .select("id,plan_date,status").eq("owner_id", ownerId).eq("plan_id", plan.id).order("plan_date");
    failOnError(daysError, "Read generated study-plan days");
    if (!days || days.length < 3) throw new Error("Study-plan fixture did not create three schedulable days.");
    const [sourceA, sourceB, destination] = days;

    const collisions = await Promise.all([
      independentRpc("reschedule_phase9_study_day", {
        p_owner_id: ownerId, p_plan_date: sourceA.plan_date, p_next_date: destination.plan_date,
      }),
      independentRpc("reschedule_phase9_study_day", {
        p_owner_id: ownerId, p_plan_date: sourceB.plan_date, p_next_date: destination.plan_date,
      }),
    ]);
    expect(collisions.map((result) => result.error)).toEqual(["study_day_collision", "study_day_collision"]);

    const { data: preservedDays, error: preservedError } = await testAdmin().from("study_plan_days")
      .select("plan_date,status").eq("owner_id", ownerId).eq("plan_id", plan.id)
      .in("id", [sourceA.id, sourceB.id, destination.id]);
    failOnError(preservedError, "Verify concurrent collision preserved schedules");
    expect(preservedDays).toHaveLength(3);
    expect(preservedDays?.every((day) => day.status === "planned")).toBe(true);

    const persistedPlan = page.locator("article").filter({
      has: page.getByRole("heading", { name: "Persisted study plan" }),
    });
    const sourceCard = persistedPlan.locator("li").filter({ hasText: sourceA.plan_date });
    const targetDateCandidates = [40, 70].map((days) => {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    });
    let targetDate = targetDateCandidates[0];
    const targetExists = await testAdmin().from("study_plan_days").select("id")
      .eq("owner_id", ownerId).eq("plan_date", targetDate).maybeSingle();
    failOnError(targetExists.error, "Check unique reschedule destination");
    if (targetExists.data) targetDate = targetDateCandidates[1];

    await sourceCard.getByLabel("New date").fill(targetDate);
    await sourceCard.getByRole("button", { name: "Reschedule" }).click();

    const rescheduledCard = persistedPlan.locator("li").filter({ hasText: targetDate });
    await expect(rescheduledCard).toContainText("rescheduled", { timeout: 15_000 });
    await rescheduledCard.getByRole("button", { name: "Mark complete" }).click();
    await expect(rescheduledCard).toContainText("completed", { timeout: 15_000 });
    await expect(rescheduledCard.getByRole("button", { name: "Mark complete" })).toHaveCount(0);

    const { data: completedDay, error: completedError } = await testAdmin().from("study_plan_days")
      .select("status,adjusted_by_user").eq("owner_id", ownerId).eq("plan_id", plan.id)
      .eq("plan_date", targetDate).single();
    failOnError(completedError, "Verify persisted daily plan completion");
    expect(completedDay).toMatchObject({ status: "completed", adjusted_by_user: true });
  });
});
