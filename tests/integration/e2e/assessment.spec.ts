import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { DeterministicMockEssayEvaluator } from "../../../src/lib/assessments/essay-evaluation";
import { createE2ETestAdmin } from "./phase11-local-admin";
import { e2eTestEnvironment } from "./test-environment";

const {
  testUrl,
  publishableKey,
  serviceRoleKey,
  ownerAEmail,
  ownerAPassword,
  ownerBEmail,
  ownerBPassword,
} = e2eTestEnvironment;
const runTag = `phase8-e2e-${Date.now()}-${randomUUID().slice(0, 8)}`;
let reviewSessionId = process.env.PHASE8_TEST_REVIEW_SESSION_ID ?? "";
let tosReviewSessionId = process.env.PHASE8_TEST_TOS_REVIEW_SESSION_ID ?? "";
const enabled = e2eTestEnvironment.enabled && process.env.PHASE8_E2E_ENABLED === "true";

type AttemptQuestionRow = {
  id: string;
  generated_question_id: string;
  question_order: number;
  question_type: string;
  question_payload: Record<string, unknown>;
};

let admin: SupabaseClient | null = null;
let ownerAClient: SupabaseClient | null = null;
let ownerAId = "";
let ownerBId = "";
const createdAttemptIds: string[] = [];
const createdFixtureSessionIds: string[] = [];
const createdFixtureMaterialIds: string[] = [];
const createdFixtureSubjectIds: string[] = [];
const preExistingAttemptIds = new Set<string>();
const preExistingMasterySnapshotIds = new Set<string>();
let preExistingDifficultyPreference: Record<string, unknown> | null = null;
let preExistingSmartReviewRecommendations: Array<Record<string, unknown>> = [];

function testAdmin() {
  if (!admin) throw new Error("Phase 8 isolated test admin is unavailable.");
  return admin;
}

function testOwnerA() {
  if (!ownerAClient) throw new Error("Phase 8 authenticated fixture owner is unavailable.");
  return ownerAClient;
}

function independentTestAdmin() {
  return createE2ETestAdmin(testUrl, publishableKey, serviceRoleKey);
}

function failOnError(error: { message: string } | null, operation: string) {
  if (error) throw new Error(`${operation} failed: ${error.message}`);
}

async function verifyReadyFixture(sessionId: string, expectedMode: "custom" | "prc_tos") {
  const { data: session, error: sessionError } = await testOwnerA().from("review_sessions")
    .select("id,review_mode,exam_blueprint_id").eq("id", sessionId).eq("owner_id", ownerAId).maybeSingle();
  failOnError(sessionError, `Verify ${expectedMode} review ownership`);
  if (!session || session.review_mode !== expectedMode || (expectedMode === "prc_tos" && !session.exam_blueprint_id)) {
    throw new Error(`The configured ${expectedMode} review fixture is unavailable or incorrectly owned.`);
  }
  const { data: jobs, error: jobsError } = await testOwnerA().from("ai_generation_jobs")
    .select("id,objective_count,essay_count").eq("review_session_id", sessionId)
    .eq("owner_id", ownerAId).eq("status", "ready").order("completed_at", { ascending: false }).limit(1);
  failOnError(jobsError, `Verify ${expectedMode} ready question set`);
  if (!jobs?.[0] || jobs[0].objective_count !== 3 || jobs[0].essay_count !== 2) {
    throw new Error(`The ${expectedMode} review fixture requires three objective and two essay questions.`);
  }
  const { data: questions, error: questionsError } = await testOwnerA().from("generated_questions")
    .select("id,question_type").eq("job_id", jobs[0].id).eq("owner_id", ownerAId);
  failOnError(questionsError, `Verify ${expectedMode} fixture questions`);
  if (!questions || questions.length !== 5
    || questions.filter((question) => question.question_type === "essay").length !== 2
    || !["identification", "multiple_choice", "multiple_response"].every((type) =>
      questions.some((question) => question.question_type === type))) {
    throw new Error(`The ${expectedMode} review fixture question set is incomplete.`);
  }
  const answerKeyCheck = await testAdmin().rpc("start_assessment_attempt", {
    p_owner_id: ownerAId,
    p_review_session_id: sessionId,
    p_mode_code: "learning",
    p_duration_seconds: null,
  });
  failOnError(answerKeyCheck.error, `Verify ${expectedMode} ready answer-key snapshot`);
  const attemptId = answerKeyCheck.data?.attemptId;
  if (!answerKeyCheck.data?.ok || typeof attemptId !== "string") {
    throw new Error(`The ${expectedMode} fixture could not create an attempt with a complete protected answer-key snapshot.`);
  }
  createdAttemptIds.push(attemptId);
  const finalizedSnapshot = await testAdmin().rpc("submit_assessment_attempt", {
    p_owner_id: ownerAId,
    p_attempt_id: attemptId,
    p_force_expired: false,
  });
  failOnError(finalizedSnapshot.error, `Finalize ${expectedMode} answer-key snapshot check`);
  if (!finalizedSnapshot.data?.ok) {
    throw new Error(`The ${expectedMode} answer-key snapshot check could not be finalized.`);
  }
}

async function createSyntheticSource(page: Page, fixtureName: string) {
  const subjectName = `${runTag}-${fixtureName}-subject`;
  const materialTitle = `${runTag}-${fixtureName}-source`;
  const syntheticText = "Synthetic educational study material for Phase 8 integration tests: documented authority, narrow scope, and later review are foundational concepts for this fictional procedure. This is not legal advice or official examination content.";

  await page.goto("/subjects");
  await page.getByLabel("Subject name").fill(subjectName);
  await page.getByRole("button", { name: "Create subject" }).click();
  await expect(page.getByRole("status")).toContainText("Subject created", { timeout: 20_000 });
  const subject = await testOwnerA().from("subjects").select("id")
    .eq("owner_id", ownerAId).eq("name", subjectName).single();
  failOnError(subject.error, `Resolve ${fixtureName} owner-created subject`);
  if (!subject.data) throw new Error(`Could not resolve the ${fixtureName} subject created through Review Studio.`);
  createdFixtureSubjectIds.push(subject.data.id);

  await page.goto("/library");
  const materialForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Save material" }) });
  await materialForm.locator('select[name="subjectId"]').selectOption(subject.data.id);
  await materialForm.locator('select[name="materialType"]').selectOption("text");
  await materialForm.locator('input[name="title"]').fill(materialTitle);
  await materialForm.locator('textarea[name="description"]').fill(syntheticText);
  await materialForm.getByRole("button", { name: "Save material" }).click();
  await expect(materialForm.getByRole("status")).toContainText("Material saved", { timeout: 20_000 });
  const material = await testOwnerA().from("materials").select("id")
    .eq("owner_id", ownerAId).eq("title", materialTitle).single();
  failOnError(material.error, `Resolve ${fixtureName} owner-created material`);
  if (!material.data) throw new Error(`Could not resolve the ${fixtureName} synthetic material.`);
  createdFixtureMaterialIds.push(material.data.id);
  return { subjectName, materialTitle, materialId: material.data.id };
}

async function configureObjectiveTypes(page: Page) {
  for (const label of ["Multiple choice", "Identification", "Multiple response"]) {
    await page.getByLabel(label, { exact: true }).check();
  }
}

async function generateCustomFixture(page: Page, source: Awaited<ReturnType<typeof createSyntheticSource>>) {
  const title = `${runTag}-custom-ready-fixture`;
  await page.goto("/review");
  await page.getByLabel(source.subjectName, { exact: true }).check();
  await page.locator("#materialId").selectOption(source.materialId);
  await page.getByLabel("Session title").fill(title);
  const mixedFormat = page.locator('input[name="formatCard"][value="mixed"]');
  await page.locator("label").filter({ has: mixedFormat }).click();
  await configureObjectiveTypes(page);
  await page.locator("#objectiveCount").fill("3");
  await page.locator("#essayCount").fill("2");
  await page.getByRole("button", { name: "Generate Review" }).click();
  await expect(page.getByRole("status")).toContainText("Review generated successfully", { timeout: 60_000 });

  const session = await testOwnerA().from("review_sessions").select("id")
    .eq("owner_id", ownerAId).eq("title", title).single();
  failOnError(session.error, "Resolve Custom Review generated by the deterministic test pipeline");
  if (!session.data) throw new Error("The generated Custom Review fixture was not persisted.");
  createdFixtureSessionIds.push(session.data.id);
  return session.data.id;
}

async function generateTosFixture(page: Page, source: Awaited<ReturnType<typeof createSyntheticSource>>) {
  const title = `${runTag}-tos-ready-fixture`;
  await page.goto("/tos");
  const materialArticle = page.locator("article").filter({ hasText: source.materialTitle });
  const mappingForm = materialArticle.locator("form");
  const officialSubject = mappingForm.locator('select[name="blueprintSubjectId"]');
  await officialSubject.selectOption({ index: 0 });
  const officialSubjectId = await officialSubject.inputValue();
  await mappingForm.getByRole("button", { name: "Save mapping" }).click();
  await expect(mappingForm.getByRole("status")).toContainText("Material mapping saved", { timeout: 20_000 });

  await page.goto("/review");
  await page.getByRole("button", { name: "PRC TOS Review" }).click();
  await page.locator(`input[name="tosSubjectId"][value="${officialSubjectId}"]`).check();
  await page.getByLabel("Session title").fill(title);
  const mixedFormat = page.locator('input[name="formatCard"][value="mixed"]');
  await page.locator("label").filter({ has: mixedFormat }).click();
  await configureObjectiveTypes(page);
  await page.locator("#objectiveCount").fill("3");
  await page.locator("#essayCount").fill("2");
  await page.getByRole("button", { name: "Generate Review" }).click();
  await expect(page.getByRole("status")).toContainText("TOS-aligned practice questions generated", { timeout: 60_000 });

  const session = await testOwnerA().from("review_sessions").select("id")
    .eq("owner_id", ownerAId).eq("title", title).single();
  failOnError(session.error, "Resolve PRC TOS Review generated by the deterministic test pipeline");
  if (!session.data) throw new Error("The generated PRC TOS fixture was not persisted.");
  createdFixtureSessionIds.push(session.data.id);
  return session.data.id;
}

async function login(page: Page, email: string, password: string) {
  const response = await page.goto("/login");
  const emailField = page.getByLabel("Email address");
  if (!await emailField.isVisible()) {
    const logoutButton = page.getByRole("button", { name: "Logout" });
    if (await logoutButton.isVisible()) {
      await logoutButton.click();
      await expect(emailField).toBeVisible({ timeout: 15_000 });
    } else if (await page.getByText(email, { exact: true }).isVisible()) {
      return;
    } else {
      throw new Error(`Login form did not load at ${page.url()} (HTTP ${response?.status() ?? "no response"}).`);
    }
  }
  await emailField.fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

async function startAttempt(page: Page, mode: "learning" | "exam", sessionId = reviewSessionId) {
  await page.goto(`/review/${sessionId}`);
  if (mode === "learning") {
    await page.getByRole("button", { name: "Start Learning Mode" }).click();
  } else {
    const examForm = page.locator("form").filter({ has: page.locator('input[name="modeCode"][value="exam"]') });
    await examForm.locator('select[name="durationMinutes"]').selectOption("15");
    await examForm.getByRole("button", { name: "Start Exam Mode" }).click();
  }
  await expect(page).toHaveURL(/\/assessments\/[0-9a-f-]+$/, { timeout: 20_000 });
  const attemptId = new URL(page.url()).pathname.split("/")[2];
  createdAttemptIds.push(attemptId);
  return attemptId;
}

async function loadAttemptQuestions(attemptId: string): Promise<AttemptQuestionRow[]> {
  const { data, error } = await testOwnerA().from("assessment_attempt_questions")
    .select("id,generated_question_id,question_order,question_type,question_payload")
    .eq("attempt_id", attemptId).order("question_order");
  failOnError(error, "Load isolated assessment questions");
  if (!data?.length) throw new Error("Could not load isolated assessment questions.");
  return data as AttemptQuestionRow[];
}

async function answerQuestion(page: Page, question: AttemptQuestionRow, response: string | string[]) {
  const navigatorButton = page.getByRole("button", {
    name: new RegExp(`^Question ${question.question_order}\\b`),
  });
  if (await navigatorButton.getAttribute("aria-current") !== "step") {
    await navigatorButton.click();
  }
  const questionText = question.question_payload.question ?? question.question_payload.prompt;
  if (typeof questionText === "string") {
    await expect(page.getByRole("heading", { name: questionText, exact: true })).toBeVisible();
  }
  if (question.question_type === "multiple_response" && Array.isArray(response)) {
    for (const option of response) await page.getByRole("checkbox", { name: option, exact: true }).check();
  } else if (["multiple_choice", "true_false"].includes(question.question_type) && typeof response === "string") {
    const answerOption = page.getByRole("radio", { name: response, exact: true });
    await expect(answerOption).toBeVisible();
    await answerOption.check();
  } else if (question.question_type === "essay") {
    await page.getByLabel("Essay response").fill(String(response));
  } else {
    await page.getByLabel("Answer", { exact: true }).fill(String(response));
  }
  await expect(page.getByRole("status").filter({
    hasText: /Answer saved|Response saved|Correct|Not quite|Not answered/,
  }).first()).toBeVisible({ timeout: 15_000 });
}

async function getDistractor(question: AttemptQuestionRow) {
  const options = question.question_payload.options;
  if (!Array.isArray(options)) throw new Error("The multiple-choice fixture has no options.");

  const { data, error } = await testAdmin().from("assessment_attempt_answer_keys")
    .select("answer_payload").eq("attempt_question_id", question.id).single();
  failOnError(error, "Load protected answer key for the synthetic test fixture");

  const payload = data?.answer_payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)
    || typeof payload.correctAnswer !== "string") {
    throw new Error("The multiple-choice fixture has no valid protected answer key.");
  }
  const distractor = options.find((option): option is string =>
    typeof option === "string" && option !== payload.correctAnswer);
  if (!distractor) throw new Error("The multiple-choice fixture has no incorrect option.");
  return distractor;
}

async function submitThroughUi(page: Page, totalQuestions: number) {
  await page.getByRole("button", { name: new RegExp(`^Question ${totalQuestions}\\b`) }).click();
  await expect(page.getByRole("button", { name: "Save response" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Submit assessment" }).click();
  await expect(page.getByRole("dialog", { name: "Submit this assessment?" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm submission" }).click();
}

test.describe("Phase 8 interactive assessment engine", () => {
  test.skip(!enabled, "Requires Phase 8 enablement, synthetic test accounts, and the explicit Testing or disposable Phase 11 local gate.");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    admin = createE2ETestAdmin(testUrl, publishableKey, serviceRoleKey);
    const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    failOnError(usersError, "Verify Phase 8 test accounts");
    if (!users) throw new Error("Could not verify Phase 8 test accounts.");
    ownerAId = users.users.find((user) => user.email?.toLowerCase() === ownerAEmail.toLowerCase())?.id ?? "";
    ownerBId = users.users.find((user) => user.email?.toLowerCase() === ownerBEmail.toLowerCase())?.id ?? "";
    if (!ownerAId || !ownerBId) throw new Error("Configured Phase 8 test owners are unavailable.");

    const fixtureOwner = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await fixtureOwner.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    failOnError(ownerSignIn.error, "Authenticate Phase 8 fixture owner");
    ownerAClient = fixtureOwner;
    const { data: modes, error: modeError } = await fixtureOwner.from("assessment_modes").select("mode_code");
    failOnError(modeError, "Verify Phase 8 mode schema");
    if (!modes?.some((mode) => mode.mode_code === "exam") || !modes.some((mode) => mode.mode_code === "learning")) {
      throw new Error("Phase 8 mode catalog is incomplete.");
    }

    if (!reviewSessionId || !tosReviewSessionId) {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await login(page, ownerAEmail, ownerAPassword);
        if (!reviewSessionId) {
          const customSource = await createSyntheticSource(page, "custom");
          reviewSessionId = await generateCustomFixture(page, customSource);
        }
        if (!tosReviewSessionId) {
          const tosSource = await createSyntheticSource(page, "tos");
          tosReviewSessionId = await generateTosFixture(page, tosSource);
        }
      } finally {
        await context.close();
      }
    }

    process.env.PHASE8_TEST_REVIEW_SESSION_ID = reviewSessionId;
    process.env.PHASE8_TEST_TOS_REVIEW_SESSION_ID = tosReviewSessionId;
    await verifyReadyFixture(reviewSessionId, "custom");
    await verifyReadyFixture(tosReviewSessionId, "prc_tos");
    const [
      { data: masterySnapshots, error: masteryError },
      { data: difficultyPreference, error: difficultyError },
      { data: smartRecommendations, error: recommendationError },
    ] = await Promise.all([
      testAdmin().from("mastery_snapshots").select("id").eq("owner_id", ownerAId),
      testAdmin().from("difficulty_preferences").select("*").eq("owner_id", ownerAId).maybeSingle(),
      testAdmin().from("smart_review_recommendations").select("*").eq("owner_id", ownerAId),
    ]);
    failOnError(masteryError, "Snapshot existing mastery records");
    failOnError(difficultyError, "Snapshot existing difficulty preference");
    failOnError(recommendationError, "Snapshot existing Smart Review recommendations");
    for (const snapshot of masterySnapshots ?? []) preExistingMasterySnapshotIds.add(snapshot.id);
    preExistingDifficultyPreference = difficultyPreference;
    preExistingSmartReviewRecommendations = smartRecommendations ?? [];

    const { data: existingAttempts, error: existingAttemptError } = await testAdmin().from("assessment_attempts")
      .select("id").eq("owner_id", ownerAId).in("review_session_id", [reviewSessionId, tosReviewSessionId]);
    failOnError(existingAttemptError, "Snapshot pre-existing assessment attempts");
    for (const attempt of existingAttempts ?? []) preExistingAttemptIds.add(attempt.id);
  });

  test.afterAll(async () => {
    if (!admin || !ownerAId || !ownerAClient) return;

    const fixtureSessionIds = [reviewSessionId, tosReviewSessionId].filter(Boolean);
    const { data: currentAttempts, error: currentAttemptError } = fixtureSessionIds.length
      ? await testAdmin().from("assessment_attempts").select("id").eq("owner_id", ownerAId)
        .in("review_session_id", fixtureSessionIds)
      : { data: [], error: null };
    failOnError(currentAttemptError, "Find assessment attempts created by this run");
    const attemptsToDelete = new Set(createdAttemptIds);
    for (const attempt of currentAttempts ?? []) {
      if (!preExistingAttemptIds.has(attempt.id)) attemptsToDelete.add(attempt.id);
    }

    if (attemptsToDelete.size) {
      const attemptIds = [...attemptsToDelete];
      const { data: questions, error: questionsError } = await testAdmin().from("assessment_attempt_questions")
        .select("id").eq("owner_id", ownerAId).in("attempt_id", attemptIds);
      failOnError(questionsError, "Find Phase 8 test attempt questions");
      const questionIds = (questions ?? []).map((question) => question.id);
      const { error: eventByAttemptError } = await testAdmin().from("learning_events").delete()
        .eq("owner_id", ownerAId).in("assessment_attempt_id", attemptIds);
      failOnError(eventByAttemptError, "Delete Phase 9 events from Phase 8 test attempts");
      if (questionIds.length) {
        const { error: eventByQuestionError } = await testAdmin().from("learning_events").delete()
          .eq("owner_id", ownerAId).in("attempt_question_id", questionIds);
        failOnError(eventByQuestionError, "Delete Phase 9 events from Phase 8 test questions");
        const { error: repetitionError } = await testAdmin().from("spaced_repetition_items").delete()
          .eq("owner_id", ownerAId).in("source_attempt_question_id", questionIds);
        failOnError(repetitionError, "Delete Phase 9 repetition items from Phase 8 test questions");
      }

      const { data: currentSnapshots, error: currentSnapshotError } = await testAdmin().from("mastery_snapshots")
        .select("id").eq("owner_id", ownerAId);
      failOnError(currentSnapshotError, "Find Phase 9 mastery snapshots created during Phase 8 tests");
      const runSnapshotIds = (currentSnapshots ?? []).map((snapshot) => snapshot.id)
        .filter((id) => !preExistingMasterySnapshotIds.has(id));
      if (runSnapshotIds.length) {
        const { error } = await testAdmin().from("mastery_snapshots").delete()
          .eq("owner_id", ownerAId).in("id", runSnapshotIds);
        failOnError(error, "Delete only Phase 9 snapshots created during Phase 8 tests");
      }

      const recommendationBaselineIds = new Set(preExistingSmartReviewRecommendations.map((row) => row.id));
      const { data: currentRecommendations, error: currentRecommendationError } = await testAdmin()
        .from("smart_review_recommendations").select("id").eq("owner_id", ownerAId);
      failOnError(currentRecommendationError, "Find Smart Review recommendations created during Phase 8 tests");
      const runRecommendationIds = (currentRecommendations ?? []).map((row) => row.id)
        .filter((id) => !recommendationBaselineIds.has(id));
      if (runRecommendationIds.length) {
        const { error } = await testAdmin().from("smart_review_recommendations").delete()
          .eq("owner_id", ownerAId).in("id", runRecommendationIds);
        failOnError(error, "Delete only Smart Review recommendations created during Phase 8 tests");
      }
      if (preExistingSmartReviewRecommendations.length) {
        const { error } = await testAdmin().from("smart_review_recommendations")
          .upsert(preExistingSmartReviewRecommendations, { onConflict: "id" });
        failOnError(error, "Restore pre-existing Smart Review recommendations");
      }

      if (preExistingDifficultyPreference) {
        const { error } = await testAdmin().from("difficulty_preferences")
          .upsert(preExistingDifficultyPreference, { onConflict: "owner_id" });
        failOnError(error, "Restore the pre-existing difficulty preference");
      } else {
        const { error } = await testAdmin().from("difficulty_preferences").delete().eq("owner_id", ownerAId);
        failOnError(error, "Delete the Phase 9 difficulty preference created during Phase 8 tests");
      }

      const { error } = await testAdmin().from("assessment_attempts").delete()
        .eq("owner_id", ownerAId).in("id", attemptIds);
      failOnError(error, "Delete Phase 8 test attempts");
      const { count, error: verifyError } = await testAdmin().from("assessment_attempts")
        .select("id", { count: "exact", head: true }).in("id", attemptIds);
      failOnError(verifyError, "Verify Phase 8 test attempt cleanup");
      if (count !== 0) throw new Error("Phase 8 test attempts remain after cleanup.");
    }

    const { data: sessions, error: sessionError } = await testOwnerA().from("review_sessions")
      .select("id").eq("owner_id", ownerAId).like("title", `${runTag}%`);
    failOnError(sessionError, "Find only this run's synthetic review sessions");
    const sessionIds = (sessions ?? []).map((session) => session.id);
    if (sessionIds.length) {
      const { data: jobs, error: jobsError } = await testOwnerA().from("ai_generation_jobs")
        .select("id").eq("owner_id", ownerAId).in("review_session_id", sessionIds);
      failOnError(jobsError, "Find only this run's generation jobs");
      const jobIds = (jobs ?? []).map((job) => job.id);
      if (jobIds.length) {
        for (const table of ["ai_provider_usage", "ai_usage_logs", "ai_cache"] as const) {
          const { error } = await testAdmin().from(table).delete().eq("owner_id", ownerAId).in("job_id", jobIds);
          failOnError(error, `Delete this run's ${table} rows`);
        }
      }
      const { error } = await testOwnerA().from("review_sessions").delete()
        .eq("owner_id", ownerAId).in("id", sessionIds);
      failOnError(error, "Delete this run's synthetic review sessions");
      const { data: remainingSessions, error: remainingSessionError } = await testOwnerA().from("review_sessions")
        .select("id").eq("owner_id", ownerAId).in("id", sessionIds);
      failOnError(remainingSessionError, "Verify synthetic review-session cleanup");
      if (remainingSessions?.length) throw new Error("Synthetic Phase 8 review sessions remain after cleanup.");
    }

    const { data: materials, error: materialError } = await testOwnerA().from("materials")
      .select("id").eq("owner_id", ownerAId).like("title", `${runTag}%`);
    failOnError(materialError, "Find only this run's synthetic materials");
    const materialIds = (materials ?? []).map((material) => material.id);
    if (materialIds.length) {
      for (const table of ["user_material_tos_mappings", "material_chunks"] as const) {
        const { error } = await testOwnerA().from(table).delete().eq("owner_id", ownerAId).in("material_id", materialIds);
        failOnError(error, `Delete this run's ${table} rows`);
      }
      const { error } = await testOwnerA().from("materials").delete()
        .eq("owner_id", ownerAId).in("id", materialIds);
      failOnError(error, "Delete this run's synthetic materials");
      const { data: remainingMaterials, error: remainingMaterialError } = await testOwnerA().from("materials")
        .select("id").eq("owner_id", ownerAId).in("id", materialIds);
      failOnError(remainingMaterialError, "Verify synthetic material cleanup");
      if (remainingMaterials?.length) throw new Error("Synthetic Phase 8 materials remain after cleanup.");
    }

    const { data: subjects, error: subjectError } = await testOwnerA().from("subjects")
      .select("id").eq("owner_id", ownerAId).like("name", `${runTag}%`);
    failOnError(subjectError, "Find only this run's synthetic subjects");
    const subjectIds = (subjects ?? []).map((subject) => subject.id);
    if (subjectIds.length) {
      const { error } = await testOwnerA().from("subjects").delete()
        .eq("owner_id", ownerAId).in("id", subjectIds);
      failOnError(error, "Delete this run's synthetic subjects");
      const { data: remainingSubjects, error: remainingSubjectError } = await testOwnerA().from("subjects")
        .select("id").eq("owner_id", ownerAId).in("id", subjectIds);
      failOnError(remainingSubjectError, "Verify synthetic subject cleanup");
      if (remainingSubjects?.length) throw new Error("Synthetic Phase 8 subjects remain after cleanup.");
    }
  });

  test("Learning Mode gives immediate feedback, autosaves, clears stale scores, and resumes", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "learning");
    const questions = await loadAttemptQuestions(attemptId);
    const objective = questions.find((question) => question.question_type === "identification");
    expect(objective).toBeDefined();
    const correctAnswer = "Documented authority";
    const autosaveStartedAt = Date.now();
    await answerQuestion(page, objective!, "  DOCUMENTED   AUTHORITY  ");
    console.log(`[phase10-measurement] learningAutosaveMs=${Date.now() - autosaveStartedAt}`);
    await expect(page.getByText("Correct", { exact: true })).toBeVisible();

    const answerInput = page.getByLabel("Answer", { exact: true });
    await answerInput.fill("");
    await expect(page.getByRole("status").filter({ hasText: "Response saved." })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('div[role="status"][aria-live="polite"]')).toHaveCount(0);
    await expect(page.getByText(`Answer: ${correctAnswer}`, { exact: true })).toHaveCount(0);
    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const hiddenClearedScore = await ownerClient.from("assessment_objective_scores").select("is_correct")
      .eq("attempt_question_id", objective!.id);
    expect(hiddenClearedScore.error).toBeNull();
    expect(hiddenClearedScore.data).toEqual([]);
    const clearedScore = await testOwnerA().from("assessment_objective_scores")
      .select("answered,is_correct,earned_points").eq("attempt_question_id", objective!.id).maybeSingle();
    failOnError(clearedScore.error, "Verify cleared response score");
    expect(clearedScore.data).toBeNull();

    const jsonNullResponse = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: objective!.id,
      p_response_payload: null,
      p_is_flagged: false,
    });
    failOnError(jsonNullResponse.error, "Save JSON-null response");
    expect(jsonNullResponse.data).toMatchObject({ ok: true, mode: "learning", saved: true });
    expect(jsonNullResponse.data?.feedback).toBeUndefined();
    const clearedJsonNullScore = await testAdmin().from("assessment_objective_scores")
      .select("attempt_question_id").eq("attempt_question_id", objective!.id).maybeSingle();
    failOnError(clearedJsonNullScore.error, "Verify unanswered score removal");
    expect(clearedJsonNullScore.data).toBeNull();

    const multipleResponse = questions.find((question) => question.question_type === "multiple_response");
    expect(multipleResponse).toBeDefined();
    const invalidObjectiveArray = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: objective!.id,
      p_response_payload: ["not", "an", "identification"],
      p_is_flagged: false,
    });
    expect(invalidObjectiveArray.data).toMatchObject({ ok: false, error: "array_response_only_for_multiple_response" });
    const invalidMultipleResponseArray = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: ["valid choice", null],
      p_is_flagged: false,
    });
    expect(invalidMultipleResponseArray.data?.ok).toBe(false);
    expect(["invalid_multiple_response_items", "invalid_response_shape"])
      .toContain(invalidMultipleResponseArray.data?.error);
    for (const whitespaceOnly of [" \t ", "\r\n", "\u00a0", "\u3000", " \t\u3000\n"]) {
      const whitespaceResponse = await testAdmin().rpc("save_assessment_response", {
        p_owner_id: ownerAId,
        p_attempt_id: attemptId,
        p_attempt_question_id: multipleResponse!.id,
        p_response_payload: [whitespaceOnly],
        p_is_flagged: false,
      });
      failOnError(whitespaceResponse.error, "Reject whitespace-only multiple-response item");
      expect(whitespaceResponse.data).toMatchObject({ ok: false, error: "invalid_multiple_response_items" });
    }
    const oversizedMultipleResponse = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: Array.from({ length: 9 }, (_, index) => `choice-${index}`),
      p_is_flagged: false,
    });
    expect(oversizedMultipleResponse.data).toMatchObject({ ok: false, error: "invalid_multiple_response_items" });
    const overlongMultipleResponseItem = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: ["x".repeat(501)],
      p_is_flagged: false,
    });
    expect(overlongMultipleResponseItem.data).toMatchObject({ ok: false, error: "invalid_multiple_response_items" });
    const invalidArrayPersistence = await testAdmin().from("assessment_responses")
      .select("response_payload").eq("attempt_question_id", multipleResponse!.id).maybeSingle();
    failOnError(invalidArrayPersistence.error, "Verify invalid multiple-response arrays were not saved");
    expect(invalidArrayPersistence.data).toBeNull();
    const savedMultipleResponse = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: ["synthetic choice"],
      p_is_flagged: false,
    });
    failOnError(savedMultipleResponse.error, "Save a valid multiple-response array");
    expect(savedMultipleResponse.data?.feedback?.answered).toBe(true);
    const savedMultipleScore = await testAdmin().from("assessment_objective_scores")
      .select("answered").eq("attempt_question_id", multipleResponse!.id).single();
    failOnError(savedMultipleScore.error, "Verify the valid multiple-response score");
    expect(savedMultipleScore.data?.answered).toBe(true);
    const emptyArrayClear = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: [],
      p_is_flagged: false,
    });
    failOnError(emptyArrayClear.error, "Clear a multiple-response answer with an empty array");
    expect(emptyArrayClear.data).toMatchObject({ ok: true, mode: "learning", saved: true });
    expect(emptyArrayClear.data?.feedback).toBeUndefined();
    const clearedArrayResponse = await testAdmin().from("assessment_responses")
      .select("response_payload").eq("attempt_question_id", multipleResponse!.id).single();
    failOnError(clearedArrayResponse.error, "Verify the empty array was saved");
    expect(clearedArrayResponse.data?.response_payload).toEqual([]);
    const clearedArrayScore = await testAdmin().from("assessment_objective_scores")
      .select("attempt_question_id").eq("attempt_question_id", multipleResponse!.id).maybeSingle();
    failOnError(clearedArrayScore.error, "Verify the empty array removed the objective score");
    expect(clearedArrayScore.data).toBeNull();

    await answerInput.fill("unrelated response");
    await expect(page.getByRole("status").filter({ hasText: "Not quite" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`Answer: ${correctAnswer}`, { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: new RegExp(`^Question ${objective!.question_order}\\b`) }).click();
    await expect(page.getByLabel("Answer", { exact: true })).toHaveValue("unrelated response");
    await page.goto(`/review/${reviewSessionId}`);
    await page.getByRole("link", { name: "Learning Mode Resume" }).click();
    await expect(page).toHaveURL(`/assessments/${attemptId}`, { timeout: 20_000 });

    const { error: answerKeyDeleteError } = await testAdmin().from("assessment_attempt_answer_keys").delete()
      .eq("attempt_question_id", multipleResponse!.id).eq("owner_id", ownerAId);
    failOnError(answerKeyDeleteError, "Remove an isolated answer key for the validation test");
    const missingAnswerKey = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: attemptId,
      p_attempt_question_id: multipleResponse!.id,
      p_response_payload: ["synthetic choice"],
      p_is_flagged: false,
    });
    failOnError(missingAnswerKey.error, "Reject response without its protected answer key");
    expect(missingAnswerKey.data).toMatchObject({ ok: false, error: "answer_key_missing" });
    const unchangedResponse = await testAdmin().from("assessment_responses")
      .select("response_payload").eq("attempt_question_id", multipleResponse!.id).maybeSingle();
    failOnError(unchangedResponse.error, "Verify missing-key response was not persisted");
    expect(unchangedResponse.data?.response_payload).toEqual([]);
  });

  test("Exam Mode withholds protected keys, scores on submit, records mistakes, and submits concurrently once", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "exam");
    const questions = await loadAttemptQuestions(attemptId);
    const identification = questions.find((question) => question.question_type === "identification");
    const multipleChoice = questions.find((question) => question.question_type === "multiple_choice");
    expect(identification).toBeDefined();
    expect(multipleChoice).toBeDefined();
    await answerQuestion(page, identification!, "Documented authority");
    await answerQuestion(page, multipleChoice!, await getDistractor(multipleChoice!));
    await expect(page.getByText("Correct", { exact: true })).toHaveCount(0);

    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const publicKeys = await ownerClient.from("generated_question_answers").select("question_id")
      .eq("question_id", identification!.generated_question_id);
    expect(publicKeys.error).not.toBeNull();
    const concealedAttemptKeys = await ownerClient.from("assessment_attempt_answer_keys")
      .select("attempt_question_id").eq("attempt_id", attemptId);
    expect(concealedAttemptKeys.error).not.toBeNull();
    const concealedScores = await ownerClient.from("assessment_objective_scores")
      .select("attempt_question_id").eq("attempt_id", attemptId);
    expect(concealedScores.error).toBeNull();
    expect(concealedScores.data).toEqual([]);

    await submitThroughUi(page, questions.length);
    await expect(page).toHaveURL(`/assessments/${attemptId}/results`, { timeout: 20_000 });
    await expect(page.getByText("Correct answer:").first()).toBeVisible();
    const { data: summary, error: summaryError } = await testAdmin().from("assessment_summaries")
      .select("objective_correct_count,objective_incorrect_count,objective_unanswered_count,objective_score,objective_possible")
      .eq("attempt_id", attemptId).single();
    failOnError(summaryError, "Load Exam Mode summary");
    expect(summary).toMatchObject({ objective_correct_count: 1, objective_incorrect_count: 1, objective_unanswered_count: 1 });
    expect(Number(summary?.objective_score)).toBe(1);
    expect(Number(summary?.objective_possible)).toBe(3);
    const { data: learningEvents, error: learningEventError } = await testAdmin().from("learning_events")
      .select("attempt_question_id").eq("owner_id", ownerAId).eq("assessment_attempt_id", attemptId);
    failOnError(learningEventError, "Verify answered-only Phase 9 event materialization");
    expect(learningEvents?.map((event) => event.attempt_question_id).sort()).toEqual(
      [identification!.id, multipleChoice!.id].sort(),
    );

    await page.getByRole("button", { name: "Add to mistake review" }).click();
    await expect(page.getByText("Mistake review entries: 1", { exact: false })).toBeVisible();
    const { data: mistakeRows, error: mistakeError } = await testAdmin().from("mistake_review_history")
      .select("id").eq("attempt_id", attemptId).eq("owner_id", ownerAId);
    failOnError(mistakeError, "Verify mistake review record");
    expect(mistakeRows).toHaveLength(1);

    const concurrentStart = await testAdmin().rpc("start_assessment_attempt", {
      p_owner_id: ownerAId,
      p_review_session_id: reviewSessionId,
      p_mode_code: "exam",
      p_duration_seconds: 3600,
    });
    failOnError(concurrentStart.error, "Start concurrent submission fixture");
    const concurrentAttemptId = concurrentStart.data?.attemptId;
    expect(concurrentStart.data?.ok).toBe(true);
    expect(typeof concurrentAttemptId).toBe("string");
    createdAttemptIds.push(concurrentAttemptId as string);
    const concurrentSubmissions = await Promise.all([
      testAdmin().rpc("submit_assessment_attempt", {
        p_owner_id: ownerAId, p_attempt_id: concurrentAttemptId, p_force_expired: false,
      }),
      testAdmin().rpc("submit_assessment_attempt", {
        p_owner_id: ownerAId, p_attempt_id: concurrentAttemptId, p_force_expired: false,
      }),
    ]);
    expect(concurrentSubmissions.every((result) => !result.error && result.data?.ok)).toBe(true);
    expect(concurrentSubmissions.filter((result) => result.data?.alreadySubmitted).length).toBe(1);
    const { data: concurrentAttempt, error: concurrentAttemptError } = await testAdmin().from("assessment_attempts")
      .select("status,submission_reason").eq("id", concurrentAttemptId).single();
    failOnError(concurrentAttemptError, "Verify concurrent submission result");
    expect(concurrentAttempt).toMatchObject({ status: "submitted", submission_reason: "manual" });

    const postSubmitWrite = await testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId, p_attempt_id: attemptId, p_attempt_question_id: identification!.id,
      p_response_payload: JSON.stringify("changed after submission"), p_is_flagged: false,
    });
    expect(postSubmitWrite.data?.ok).toBe(false);
  });

  test("server deadline expires an exam and submits its saved responses", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "exam");
    const simulatedStart = new Date(Date.now() - 120_000).toISOString();
    const { error } = await testAdmin().from("assessment_timers")
      .update({ started_at: simulatedStart, deadline_at: new Date(Date.now() - 1000).toISOString() })
      .eq("attempt_id", attemptId).eq("owner_id", ownerAId);
    failOnError(error, "Set isolated test timer deadline");
    await page.reload();
    await expect(page).toHaveURL(`/assessments/${attemptId}/results`, { timeout: 15_000 });
    const { data: attempt, error: attemptError } = await testAdmin().from("assessment_attempts")
      .select("status,submission_reason").eq("id", attemptId).eq("owner_id", ownerAId).single();
    failOnError(attemptError, "Verify expired assessment");
    expect(attempt).toEqual({ status: "expired", submission_reason: "time_expired" });
  });

  test("pending essays stay unscored and concurrent deterministic evaluations refresh the summary", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "learning");
    const questions = await loadAttemptQuestions(attemptId);
    const essays = questions.filter((question) => question.question_type === "essay");
    expect(essays).toHaveLength(2);
    await answerQuestion(page, essays[0], "Documented authority and narrow scope support later review of the decision.");
    await submitThroughUi(page, questions.length);
    await expect(page).toHaveURL(`/assessments/${attemptId}/results`, { timeout: 20_000 });
    await expect(page.getByText("Essay evaluation pending", { exact: true })).toBeVisible();
    const { data: pendingSummary, error: pendingError } = await testAdmin().from("assessment_summaries")
      .select("essay_score,essay_pending_count,essay_unanswered_count,overall_score")
      .eq("attempt_id", attemptId).single();
    failOnError(pendingError, "Verify pending essay summary");
    expect(pendingSummary?.essay_score).toBeNull();
    expect(pendingSummary?.overall_score).toBeNull();
    expect(pendingSummary?.essay_pending_count).toBe(1);
    expect(pendingSummary?.essay_unanswered_count).toBe(1);
    await page.getByRole("button", { name: "Request available practice feedback" }).first().click();
    await expect(page.getByText(/^Practice feedback:/).first()).toBeVisible({ timeout: 15_000 });
    const { data: evaluation, error: evaluationError } = await testAdmin().from("assessment_essay_evaluations")
      .select("evaluation_status,score,evaluator_kind")
      .eq("attempt_question_id", essays[0].id).eq("owner_id", ownerAId).single();
    failOnError(evaluationError, "Verify deterministic essay evaluation");
    expect(evaluation).toMatchObject({ evaluation_status: "completed", evaluator_kind: "deterministic_mock" });
    expect(Number(evaluation?.score)).toBeGreaterThanOrEqual(0);

    const concurrentStart = await testAdmin().rpc("start_assessment_attempt", {
      p_owner_id: ownerAId,
      p_review_session_id: reviewSessionId,
      p_mode_code: "learning",
      p_duration_seconds: null,
    });
    failOnError(concurrentStart.error, "Start concurrent essay evaluation fixture");
    const concurrentAttemptId = concurrentStart.data?.attemptId;
    expect(concurrentStart.data?.ok).toBe(true);
    expect(typeof concurrentAttemptId).toBe("string");
    createdAttemptIds.push(concurrentAttemptId as string);
    const concurrentQuestions = await loadAttemptQuestions(concurrentAttemptId as string);
    const concurrentEssays = concurrentQuestions.filter((question) => question.question_type === "essay");
    expect(concurrentEssays).toHaveLength(2);
    const evaluator = new DeterministicMockEssayEvaluator();
    const essayInputs = [
      {
        response: "Documented authority, narrow scope, and later review support accountability.",
        expectedKeyConcepts: ["documented authority", "narrow scope", "later review"],
        criteria: ["source-grounded concepts", "clear explanation", "reasoning"],
      },
      {
        response: "Later review can support accountability.",
        expectedKeyConcepts: ["later review", "documented authority", "accountability"],
        criteria: ["source-grounded concepts", "clear explanation", "reasoning"],
      },
    ];
    const evaluations = await Promise.all(essayInputs.map((input) => evaluator.evaluate({
      prompt: "Synthetic educational prompt.",
      ...input,
    })));
    const savedResponses = await Promise.all(concurrentEssays.map((essay, index) => testAdmin().rpc("save_assessment_response", {
      p_owner_id: ownerAId,
      p_attempt_id: concurrentAttemptId,
      p_attempt_question_id: essay.id,
      p_response_payload: JSON.stringify(essayInputs[index].response),
      p_is_flagged: false,
    })));
    expect(savedResponses.every((result) => !result.error && result.data?.ok)).toBe(true);
    const submitted = await testAdmin().rpc("submit_assessment_attempt", {
      p_owner_id: ownerAId, p_attempt_id: concurrentAttemptId, p_force_expired: false,
    });
    failOnError(submitted.error, "Submit concurrent essay evaluation fixture");
    expect(submitted.data?.ok).toBe(true);

    const { data: pendingConcurrentSummary, error: pendingConcurrentSummaryError } = await testAdmin()
      .from("assessment_summaries")
      .select("essay_score,essay_pending_count,essay_unanswered_count,overall_score")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId).single();
    failOnError(pendingConcurrentSummaryError, "Verify pending concurrent essay summary");
    expect(pendingConcurrentSummary).toMatchObject({
      essay_score: null,
      essay_pending_count: 2,
      essay_unanswered_count: 0,
      overall_score: null,
    });
    const { data: pendingSubjectSummaries, error: pendingSubjectSummariesError } = await testAdmin()
      .from("assessment_subject_summaries")
      .select("essay_score,essay_pending_count,essay_unanswered_count")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId);
    failOnError(pendingSubjectSummariesError, "Verify pending subject essay summaries");
    expect(pendingSubjectSummaries?.reduce((total, row) => total + row.essay_pending_count, 0)).toBe(2);
    expect(pendingSubjectSummaries?.filter((row) => row.essay_pending_count > 0)
      .every((row) => row.essay_score === null)).toBe(true);

    const crossOwnerEvaluation = await independentTestAdmin().rpc("save_assessment_essay_evaluation", {
      p_owner_id: ownerBId,
      p_attempt_question_id: concurrentEssays[0].id,
      p_score: 50,
      p_feedback: "Synthetic cross-owner rejection test.",
      p_rubric_results: { crossOwnerTest: true },
      p_evaluator_kind: "deterministic_mock",
      p_evaluator_model: "concept-coverage-v1",
    });
    failOnError(crossOwnerEvaluation.error, "Reject cross-owner essay evaluation");
    expect(crossOwnerEvaluation.data).toMatchObject({ ok: false, error: "evaluation_unavailable" });

    const makeEvaluationRequest = (essay: AttemptQuestionRow, score: number, feedback: string) =>
      independentTestAdmin().rpc("save_assessment_essay_evaluation", {
        p_owner_id: ownerAId,
        p_attempt_question_id: essay.id,
        p_score: score,
        p_feedback: feedback,
        p_rubric_results: { concurrentTest: true },
        p_evaluator_kind: "deterministic_mock",
        p_evaluator_model: "concept-coverage-v1",
      });
    const nullRubricResult = await testAdmin().rpc("save_assessment_essay_evaluation", {
      p_owner_id: ownerAId,
      p_attempt_question_id: concurrentEssays[0].id,
      p_score: 50,
      p_feedback: "Synthetic rubric-null rejection test.",
      p_rubric_results: null,
      p_evaluator_kind: "deterministic_mock",
      p_evaluator_model: "concept-coverage-v1",
    });
    failOnError(nullRubricResult.error, "Reject SQL NULL rubric results");
    expect(nullRubricResult.data).toMatchObject({ ok: false, error: "invalid_evaluation" });
    const nullEvaluatorKind = await testAdmin().rpc("save_assessment_essay_evaluation", {
      p_owner_id: ownerAId,
      p_attempt_question_id: concurrentEssays[0].id,
      p_score: 50,
      p_feedback: "Synthetic evaluator-null rejection test.",
      p_rubric_results: {},
      p_evaluator_kind: null,
      p_evaluator_model: "concept-coverage-v1",
    });
    failOnError(nullEvaluatorKind.error, "Reject SQL NULL evaluator kind");
    expect(nullEvaluatorKind.data).toMatchObject({ ok: false, error: "invalid_evaluation" });
    const concurrentEvaluations = await Promise.all([
      ...concurrentEssays.map((essay, index) =>
        makeEvaluationRequest(essay, evaluations[index].score, evaluations[index].feedback)),
      makeEvaluationRequest(
        concurrentEssays[0],
        evaluations[0].score === 0 ? 1 : evaluations[0].score - 1,
        "Concurrent duplicate evaluation must not overwrite the first result.",
      ),
    ]);
    expect(concurrentEvaluations.every((result) => !result.error && result.data?.ok)).toBe(true);
    expect([concurrentEvaluations[0], concurrentEvaluations[2]]
      .filter((result) => result.data?.alreadyEvaluated)).toHaveLength(1);
    const { data: savedConcurrentEvaluations, error: savedConcurrentEvaluationsError } = await testAdmin()
      .from("assessment_essay_evaluations").select("attempt_question_id,evaluation_status,score")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId);
    failOnError(savedConcurrentEvaluationsError, "Verify serialized essay evaluations");
    expect(savedConcurrentEvaluations).toHaveLength(2);
    expect(savedConcurrentEvaluations?.every((evaluation) => evaluation.evaluation_status === "completed")).toBe(true);
    const { data: concurrentSummary, error: concurrentSummaryError } = await testAdmin().from("assessment_summaries")
      .select("objective_score,objective_possible,essay_score,essay_possible,essay_pending_count,overall_score")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId).single();
    failOnError(concurrentSummaryError, "Verify concurrent essay summary refresh");
    const expectedEssayTotal = (savedConcurrentEvaluations ?? [])
      .reduce((total, result) => total + Number(result.score), 0);
    expect(Number(concurrentSummary?.essay_score)).toBeCloseTo(expectedEssayTotal, 2);
    expect(concurrentSummary?.essay_pending_count).toBe(0);
    expect(concurrentSummary?.overall_score).toBeCloseTo(
      100 * (Number(concurrentSummary?.objective_score) + expectedEssayTotal)
        / (Number(concurrentSummary?.objective_possible) + Number(concurrentSummary?.essay_possible)),
      2,
    );

    const { data: subjectSummaries, error: subjectSummariesError } = await testAdmin()
      .from("assessment_subject_summaries")
      .select("objective_score,objective_possible,essay_score,essay_possible,essay_pending_count")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId);
    failOnError(subjectSummariesError, "Verify completed subject summary refresh");
    expect(subjectSummaries?.length).toBeGreaterThan(0);
    expect(subjectSummaries?.reduce((total, row) => total + Number(row.essay_score), 0))
      .toBeCloseTo(Number(concurrentSummary?.essay_score), 2);
    expect(subjectSummaries?.reduce((total, row) => total + Number(row.objective_score), 0))
      .toBeCloseTo(Number(concurrentSummary?.objective_score), 2);
    expect(subjectSummaries?.reduce((total, row) => total + Number(row.essay_pending_count), 0)).toBe(0);

    const conflictingRetry = await independentTestAdmin().rpc("save_assessment_essay_evaluation", {
      p_owner_id: ownerAId,
      p_attempt_question_id: concurrentEssays[0].id,
      p_score: evaluations[0].score === 0 ? 1 : evaluations[0].score - 1,
      p_feedback: "A later conflicting retry must not overwrite the completed evaluation.",
      p_rubric_results: { conflictingRetry: true },
      p_evaluator_kind: "deterministic_mock",
      p_evaluator_model: "concept-coverage-v1",
    });
    failOnError(conflictingRetry.error, "Verify idempotent conflicting essay evaluation retry");
    expect(conflictingRetry.data).toMatchObject({ ok: true, alreadyEvaluated: true, status: "completed" });
    const { data: retrySummary, error: retrySummaryError } = await testAdmin().from("assessment_summaries")
      .select("essay_score,essay_pending_count,overall_score")
      .eq("attempt_id", concurrentAttemptId).eq("owner_id", ownerAId).single();
    failOnError(retrySummaryError, "Verify conflicting retry preserved the assessment summary");
    expect(retrySummary).toEqual(concurrentSummary
      && {
        essay_score: concurrentSummary.essay_score,
        essay_pending_count: concurrentSummary.essay_pending_count,
        overall_score: concurrentSummary.overall_score,
      });
  });

  test("owner RLS hides attempts from the second account", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "learning");
    const ownerB = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const signIn = await ownerB.auth.signInWithPassword({ email: ownerBEmail, password: ownerBPassword });
    expect(signIn.error).toBeNull();
    const hidden = await ownerB.from("assessment_attempts").select("id").eq("id", attemptId);
    expect(hidden.error).toBeNull();
    expect(hidden.data).toEqual([]);
    const browser = page.context().browser();
    if (!browser) throw new Error("Could not create an isolated browser context for the second owner.");
    const ownerBContext = await browser.newContext();
    try {
      const ownerBPage = await ownerBContext.newPage();
      await login(ownerBPage, ownerBEmail, ownerBPassword);
      await ownerBPage.goto(`/assessments/${attemptId}`);
      await expect(ownerBPage).toHaveURL(/\/review(?:\?|$)/);
    } finally {
      await ownerBContext.close();
    }
  });

  test("PRC TOS attempt results retain the official subject breakdown", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const attemptId = await startAttempt(page, "learning", tosReviewSessionId);
    const questions = await loadAttemptQuestions(attemptId);
    await submitThroughUi(page, questions.length);
    await expect(page).toHaveURL(`/assessments/${attemptId}/results`, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Subject-level performance" })).toBeVisible();
    const { data: subjectRows, error } = await testAdmin().from("assessment_subject_summaries")
      .select("subject_label,blueprint_subject_id")
      .eq("attempt_id", attemptId).eq("owner_id", ownerAId);
    failOnError(error, "Verify PRC TOS subject breakdown");
    expect(subjectRows).toHaveLength(1);
    expect(subjectRows?.[0].blueprint_subject_id).toBeTruthy();
  });
});
