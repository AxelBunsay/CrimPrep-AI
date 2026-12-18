import { test, expect } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { validateQualityQuestion } from "../../src/lib/question-quality/validation";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const freshAcceptance = process.env.PHASE127_FRESH_TEST === "true" && url === "http://127.0.0.1:57021";
test.skip(!freshAcceptance, "Synthetic examination capacity tests run only on the disposable Phase 12.11 stack at 127.0.0.1:57021.");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url ?? "http://127.0.0.1:57021", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "missing-test-service-key", options);
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "missing-test-publishable-key";
const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const email = `phase127-${tag}@example.test`;
const otherEmail = `phase127-observer-${tag}@example.test`;
const password = `Synthetic-${tag}-A1!`;
let ownerId = "";
let owner: SupabaseClient;
let other: SupabaseClient;
let otherId = "";

const checklist = Object.fromEntries(["factualAccuracy", "answerDefensibility", "sourceCurrency", "subjectAlignment", "competencyAlignment", "cognitiveClassification", "difficultyBasis", "duplicatePurpose", "originality", "academicSafety"].map(key => [key, true]));
const note = "Disposable synthetic capacity fixture only; this is not genuine academic verification.";

test.describe.configure({ mode: "serial", timeout: 300_000 });

test.beforeAll(async () => {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(created.error).toBeNull();
  ownerId = created.data.user!.id;
  const observer = await admin.auth.admin.createUser({ email: otherEmail, password, email_confirm: true });
  expect(observer.error).toBeNull();
  otherId = observer.data.user!.id;
  owner = createClient(url!, publicKey, options);
  other = createClient(url!, publicKey, options);
  expect((await admin.from("question_quality_reviewers").insert({ user_id: ownerId, scope: "synthetic" })).error).toBeNull();

  const { data: subjects, error: subjectError } = await admin.from("exam_blueprint_subjects").select("id").order("sort_order");
  expect(subjectError).toBeNull();
  expect(subjects).toHaveLength(6);
  const [areas, modules, lessons, revisions, competencyMappings, competencies, cognitiveLevels, lessonReferences, academicReferences] = await Promise.all([
    admin.from("learning_coverage_areas").select("id,blueprint_subject_id"),
    admin.from("learning_modules").select("id,coverage_area_id,status"),
    admin.from("learning_lessons").select("id,module_id,source_version,status,verification_status"),
    admin.from("lesson_revisions").select("id,lesson_id,version,revision_status"),
    admin.from("competency_lesson_mappings").select("lesson_id,revision_id,competency_id"),
    admin.from("exam_competencies").select("id,blueprint_subject_id"),
    admin.from("bloom_cognitive_levels").select("id").limit(1).single(),
    admin.from("lesson_references").select("lesson_id,reference_id,citation_label"),
    admin.from("academic_references").select("id,title,source_url,verification_status"),
  ]);
  for (const result of [areas, modules, lessons, revisions, competencyMappings, competencies, lessonReferences, academicReferences]) expect(result.error).toBeNull();
  expect(cognitiveLevels.error).toBeNull();
  const policy = await admin.from("rating_policies").select("id").eq("status", "active").single();
  expect(policy.error).toBeNull();
  const weights = await admin.from("rating_policy_subject_weights").select("blueprint_subject_id,weight_percentage,sort_order").eq("policy_id", policy.data!.id).order("sort_order");
  expect(weights.error).toBeNull();
  const allocation = (count: number) => {
    const rows = weights.data!.map(row => ({ ...row, base: Math.floor(count * row.weight_percentage / 100), rem: count * row.weight_percentage / 100 % 1 }));
    const rest = count - rows.reduce((sum, row) => sum + row.base, 0);
    const ranked = [...rows].sort((a, b) => b.rem - a.rem || a.sort_order - b.sort_order);
    const add = new Set(ranked.slice(0, rest).map(row => row.blueprint_subject_id));
    return rows.map(row => ({ id: row.blueprint_subject_id, count: row.base + Number(add.has(row.blueprint_subject_id)) }));
  };

  const plans = allocation(180);
  const samples = new Map<string, { lesson_id: string; revision_id: string; competency_id: string; bloom_id: string; source: { title: string; url: string; locator: string } }>();
  for (const part of plans) {
    const areaIds = new Set(areas.data!.filter(row => row.blueprint_subject_id === part.id).map(row => row.id));
    const moduleIds = new Set(modules.data!.filter(row => row.status === "published" && areaIds.has(row.coverage_area_id)).map(row => row.id));
    const sample = lessons.data!.find(lesson => {
      if (lesson.status !== "published" || lesson.verification_status !== "verified" || !moduleIds.has(lesson.module_id)) return false;
      const revision = revisions.data!.find(row => row.lesson_id === lesson.id && row.version === lesson.source_version && row.revision_status === "published");
      const mapping = competencyMappings.data!.find(row => row.lesson_id === lesson.id && row.revision_id === revision?.id && competencies.data!.some(comp => comp.id === row.competency_id && comp.blueprint_subject_id === part.id));
      const ref = lessonReferences.data!.find(row => row.lesson_id === lesson.id);
      return Boolean(revision && mapping && ref && academicReferences.data!.some(source => source.id === ref.reference_id && source.verification_status === "verified" && source.source_url?.startsWith("https://")));
    });
    expect(sample, `review-ready source fixture for ${part.id}`).toBeTruthy();
    const revision = revisions.data!.find(row => row.lesson_id === sample!.id && row.version === sample!.source_version && row.revision_status === "published")!;
    const mapping = competencyMappings.data!.find(row => row.lesson_id === sample!.id && row.revision_id === revision.id && competencies.data!.some(comp => comp.id === row.competency_id && comp.blueprint_subject_id === part.id))!;
    const ref = lessonReferences.data!.find(row => row.lesson_id === sample!.id)!;
    const source = academicReferences.data!.find(row => row.id === ref.reference_id && row.verification_status === "verified" && row.source_url?.startsWith("https://"))!;
    samples.set(part.id, { lesson_id: sample!.id, revision_id: revision.id, competency_id: mapping.competency_id, bloom_id: cognitiveLevels.data!.id,
      source: { title: source.title, url: source.source_url, locator: ref.citation_label || source.title } });
  }

  let fixtureNumber = 0;
  const fixtures = plans.flatMap(part => Array.from({ length: part.count }, () => {
    const source = samples.get(part.id)!;
    const number = ++fixtureNumber;
    const fixturePrompt = `Synthetic software capacity marker ${tag} item ${number}: identify the designated fixture response for this test.`;
    const answer = `Fixture response ${number}`;
    const question = { type: "multiple_choice", prompt: fixturePrompt, options: [answer, `Distractor ${number}`], answer,
      explanation: `Synthetic software fixture ${number}. This text only exercises examination delivery and scoring and makes no academic claim.`,
      subjectId: part.id, competencyId: source.competency_id, bloomLevelId: source.bloom_id, difficulty: "unclassified", difficultyBasis: "unclassified",
      sources: [{ ...source.source, revisionDate: null, verificationStatus: "verified" }] };
    return { origin: "synthetic", test_owner: ownerId, author_id: otherId, lesson_id: source.lesson_id, revision_id: source.revision_id, question };
  }));

  const inserted = await admin.from("question_quality_versions").insert(fixtures).select("id,question");
  expect(inserted.error).toBeNull();
  expect(inserted.data).toHaveLength(180);
  const ordered = [...inserted.data!].sort((a, b) => String(a.question.prompt).localeCompare(String(b.question.prompt)));
  for (const row of ordered) {
    const report = validateQualityQuestion(row.question);
    expect(report.structuralPass, String(row.id)).toBe(true);
    const validated = await admin.rpc("transition_question_quality", { p_id: row.id, p_expected: 0, p_action: "validate", p_actor: ownerId, p_report: report });
    expect(validated.error, `structural validation ${row.id}`).toBeNull();
    expect(validated.data.ok).toBe(true);
    const approved = await admin.rpc("transition_question_quality", { p_id: row.id, p_expected: 2, p_action: "approve", p_actor: ownerId, p_note: note, p_checklist: checklist });
    expect(approved.error, `synthetic scoped approval ${row.id}`).toBeNull();
    expect(approved.data.ok).toBe(true);
    const published = await admin.rpc("transition_question_quality", { p_id: row.id, p_expected: 3, p_action: "publish", p_actor: ownerId, p_note: note });
    expect(published.error, `synthetic scoped publication ${row.id}`).toBeNull();
    expect(published.data.ok).toBe(true);
  }
  const bank = await admin.from("mock_exam_question_bank").select("id,subject_id,fingerprint,test_owner").eq("test_owner", ownerId);
  expect(bank.error).toBeNull();
  expect(bank.data).toHaveLength(180);
  expect(new Set(bank.data!.map(row => row.fingerprint)).size).toBe(180);
  expect(bank.data!.every(row => row.test_owner === ownerId)).toBe(true);
});

test.afterAll(async () => {
  if (!ownerId) return;
  await owner?.auth.signOut();
  await other?.auth.signOut();
  // Delete QA history through its owning test rows first because history retains actor IDs.
  const rows = await admin.from("question_quality_versions").select("id").eq("test_owner", ownerId);
  if (rows.error) throw rows.error;
  for (const row of rows.data ?? []) {
    const removedRow = await admin.from("question_quality_versions").delete().eq("id", row.id).eq("test_owner", ownerId);
    if (removedRow.error) throw removedRow.error;
  }
  const observerRemoved = await admin.auth.admin.deleteUser(otherId);
  if (observerRemoved.error) throw observerRemoved.error;
  // The test owner, assessment attempts and private rows are all scoped to this disposable user.
  const removed = await admin.auth.admin.deleteUser(ownerId);
  if (removed.error) throw removed.error;
  const residual = await admin.from("question_quality_versions").select("id").eq("test_owner", ownerId);
  expect(residual.data ?? []).toEqual([]);
  const reviewer = await admin.from("question_quality_reviewers").select("user_id").eq("user_id", ownerId);
  expect(reviewer.data ?? []).toEqual([]);
});

test("60/120/180-question capacity preserves PRC weights and scores in isolation", async () => {
  expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
  expect((await other.auth.signInWithPassword({ email: otherEmail, password })).error).toBeNull();
  const expected = new Map([[60, [12, 12, 12, 9, 9, 6]], [120, [24, 24, 24, 18, 18, 12]], [180, [36, 36, 36, 27, 27, 18]]]);
  for (const count of [60, 120, 180]) {
    const created = await admin.rpc("create_mock_examination", { p_owner: ownerId, p_count: count, p_minutes: 60 });
    expect(created.error, `create ${count}`).toBeNull();
    expect(created.data.ok).toBe(true);
    const attemptId = created.data.attemptId as string;
    const mock = await owner.from("mock_examinations").select("configuration").eq("attempt_id", attemptId).single();
    expect(mock.error).toBeNull();
    const split = (mock.data!.configuration.allocation as Array<{ count: number }>).map(row => row.count);
    expect(split).toEqual(expected.get(count));
    const questions = await admin.from("assessment_attempt_questions").select("id,question_payload").eq("attempt_id", attemptId).order("question_order");
    expect(questions.error).toBeNull();
    expect(questions.data).toHaveLength(count);
    expect(new Set(questions.data!.map(row => row.question_payload.contentFingerprint)).size).toBe(count);
    expect(questions.data!.every(row => row.question_payload.qaQuestionId && row.question_payload.qaSources?.length && !row.question_payload.correctAnswer)).toBe(true);
    expect((await owner.from("mock_exam_question_bank").select("id")).error).not.toBeNull();
    expect((await owner.from("assessment_attempt_answer_keys").select("*").eq("attempt_id", attemptId)).error).not.toBeNull();
    expect((await other.from("mock_examinations").select("attempt_id").eq("attempt_id", attemptId)).data).toEqual([]);
    expect((await other.from("assessment_attempt_questions").select("id").eq("attempt_id", attemptId)).data).toEqual([]);
    expect((await admin.from("mock_examinations").update({ configuration: {} }).eq("attempt_id", attemptId)).error).not.toBeNull();
    const keys = await admin.from("assessment_attempt_answer_keys").select("attempt_question_id,answer_payload").eq("attempt_id", attemptId);
    expect(keys.error).toBeNull();
    expect(keys.data).toHaveLength(count);
    for (let i = 0; i < questions.data!.length; i++) {
      const question = questions.data![i];
      const key = keys.data!.find(row => row.attempt_question_id === question.id)!.answer_payload;
      const response = i === 0 ? key.correctAnswer : i === 1 ? "Deliberately incorrect synthetic response" : null;
      const saved = await admin.rpc("save_assessment_response", { p_owner_id: ownerId, p_attempt_id: attemptId, p_attempt_question_id: question.id, p_response_payload: response, p_is_flagged: false });
      expect(saved.error).toBeNull();
      expect(saved.data.ok).toBe(true);
    }
    const submitted = await admin.rpc("submit_assessment_attempt", { p_owner_id: ownerId, p_attempt_id: attemptId, p_force_expired: false });
    expect(submitted.error).toBeNull();
    expect(submitted.data.ok).toBe(true);
    const scores = await owner.from("assessment_summaries").select("objective_correct_count,objective_incorrect_count,objective_unanswered_count").eq("attempt_id", attemptId).single();
    expect(scores.error).toBeNull();
    expect(scores.data).toMatchObject({ objective_correct_count: 1, objective_incorrect_count: 1, objective_unanswered_count: count - 2 });
  }
});

test("offline recovery and concurrent submission preserve one result and one rating snapshot", async ({ page }) => {
  expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
  const created = await admin.rpc("create_mock_examination", { p_owner: ownerId, p_count: 60, p_minutes: 30 });
  expect(created.error).toBeNull();
  expect(created.data.ok).toBe(true);
  const attemptId = created.data.attemptId as string;
  const questions = await admin.from("assessment_attempt_questions").select("id").eq("attempt_id", attemptId).order("question_order");
  expect(questions.error).toBeNull();
  expect(questions.data).toHaveLength(60);

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/dashboard/);
  await page.goto(`/assessments/${attemptId}`);
  await expect(page.getByText("Question 1 of 60", { exact: true })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByRole("radio").first().check();
  await expect(page.getByRole("alert").filter({ hasText: "Response not saved" })).toContainText("not saved", { timeout: 15000 });
  await page.getByRole("button", { name: "Next question", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Response not saved" })).toBeVisible();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Save response", exact: true }).click();
  await page.getByRole("button", { name: "Submit examination", exact: true }).click();
  await page.getByRole("button", { name: "Confirm submission" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Some responses are not saved" })).toBeVisible();
  await page.getByRole("button", { name: /^Question 1, / }).click();
  await page.getByRole("button", { name: "Save response", exact: true }).click();
  await expect(page.getByText("Response saved.", { exact: true })).toBeVisible();
  const savedResponse = await owner.from("assessment_responses").select("response_payload").eq("attempt_question_id", questions.data![0].id).single();
  expect(savedResponse.error).toBeNull();
  expect(savedResponse.data!.response_payload).not.toBeNull();
  await page.reload();
  await expect(page.getByRole("radio").first()).toBeChecked();

  const submitted = await Promise.all([1, 2].map(() => admin.rpc("submit_assessment_attempt", { p_owner_id: ownerId, p_attempt_id: attemptId, p_force_expired: false })));
  expect(submitted.every(result => !result.error && result.data.ok)).toBe(true);
  const scores = await owner.from("assessment_objective_scores").select("attempt_question_id").eq("attempt_id", attemptId);
  expect(scores.error).toBeNull();
  expect(scores.data).toHaveLength(60);
  await page.getByRole("button", { name: "Submit examination", exact: true }).click();
  await page.getByRole("button", { name: "Confirm submission" }).click();
  await page.waitForURL(/results$/);
  await expect(page.getByText(/Simulated weighted rating:/)).toBeVisible();
  const snapshots = await owner.from("assessment_rating_snapshots").select("*").eq("attempt_id", attemptId);
  expect(snapshots.error).toBeNull();
  expect(snapshots.data).toHaveLength(1);
  expect((await admin.from("assessment_rating_snapshots").update({ overall_rating: 99 }).eq("attempt_id", attemptId)).error).not.toBeNull();
  expect((await owner.from("assessment_rating_snapshots").select("*").eq("attempt_id", attemptId)).data).toEqual(snapshots.data);

});

test("the authenticated examination player accepts a supported synthetic examination", async ({ page }) => {
  await owner.auth.signInWithPassword({ email, password });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/dashboard/);
  await page.goto("/mock-exams");
  await expect(page.getByRole("heading", { name: "Comprehensive Mock Board Examination", exact: true })).toBeVisible();
  for (const preset of [/Quick Mock/, /Standard Mock/, /Extended Mock/]) await expect(page.getByRole("button", { name: preset })).toBeEnabled();
  await page.getByRole("button", { name: /Quick Mock/ }).click();
  await page.getByRole("button", { name: "Start mock examination" }).click();
  await page.waitForURL(/assessments\/[a-f0-9-]+$/);
  await expect(page.getByText("Question 1 of 60", { exact: true })).toBeVisible();
  const attemptId = page.url().match(/assessments\/([a-f0-9-]+)$/)?.[1];
  expect(attemptId).toBeTruthy();
  const questions = await admin.from("assessment_attempt_questions").select("id,question_payload").eq("attempt_id", attemptId!).order("question_order");
  expect(questions.error).toBeNull();
  expect(questions.data).toHaveLength(60);
  const keys = await admin.from("assessment_attempt_answer_keys").select("attempt_question_id,answer_payload").eq("attempt_id", attemptId!);
  expect(keys.error).toBeNull();
  expect(keys.data).toHaveLength(60);
  expect((await owner.from("assessment_attempt_answer_keys").select("*").eq("attempt_id", attemptId!)).error).not.toBeNull();
  expect((await owner.from("mock_exam_question_bank").select("*")).error).not.toBeNull();
  expect((await other.from("assessment_attempt_questions").select("id").eq("attempt_id", attemptId!)).data).toEqual([]);

  await page.getByLabel("Flag for later review").check();
  await page.getByRole("button", { name: "Save response", exact: true }).click();
  await expect(page.getByText("Response saved.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Flag for later review")).toBeChecked();
  const firstSubject = await owner.from("exam_blueprint_subjects").select("official_name").eq("id", questions.data![0].question_payload.blueprintSubjectId).single();
  expect(firstSubject.error).toBeNull();
  await page.getByLabel("Subject sections").getByRole("button", { name: firstSubject.data!.official_name, exact: true }).click();
  await page.getByRole("button", { name: /^Question 1, / }).click();
  await page.getByRole("button", { name: "Next question", exact: true }).click();
  await expect(page.getByText("Question 2 of 60", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  const radios = page.getByRole("radio");
  const questionOneKey = keys.data!.find(row => row.attempt_question_id === questions.data![0].id)!.answer_payload;
  expect(questions.data![0].question_payload.correctAnswer).toBeUndefined();
  await radios.first().check();
  await page.getByRole("button", { name: "Save response", exact: true }).click();
  await expect(page.getByText("Response saved.", { exact: true })).toBeVisible();
  const persisted = await owner.from("assessment_responses").select("response_payload").eq("attempt_question_id", questions.data![0].id).single();
  expect(persisted.error).toBeNull();
  expect(persisted.data!.response_payload).toEqual(questionOneKey.correctAnswer);
  await page.reload();
  await expect(page.getByLabel("Flag for later review")).toBeChecked();
  await expect(page.getByRole("radio").first()).toBeChecked();
  await page.getByRole("button", { name: "Submit examination", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("59 unanswered");
  await page.getByRole("button", { name: "Confirm submission" }).click();
  await page.waitForURL(/results$/);
  await expect(page.getByRole("heading", { name: "Mock examination analysis" })).toBeVisible();
  await expect(page.getByText(/Simulated weighted rating:/)).toBeVisible();
  const summary = await owner.from("assessment_summaries").select("objective_correct_count,objective_incorrect_count,objective_unanswered_count").eq("attempt_id", attemptId!).single();
  expect(summary.error).toBeNull();
  expect(summary.data).toMatchObject({ objective_correct_count: 1, objective_incorrect_count: 0, objective_unanswered_count: 59 });
  const rating = await owner.from("assessment_rating_snapshots").select("complete,overall_rating").eq("attempt_id", attemptId!).single();
  expect(rating.error).toBeNull();
  expect(rating.data!.complete).toBe(true);
  expect(rating.data!.overall_rating).not.toBeNull();
  await page.getByRole("link", { name: "Review relevant lesson" }).first().click();
  await expect(page).toHaveURL(/library\//);
  await page.goto("/mock-exams");
  await expect(page.getByText(/Change from comparable exam:/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recurring mistake observations" })).toBeVisible();

  await page.getByLabel("Examination scope").selectOption((await owner.from("exam_blueprint_subjects").select("id").order("sort_order")).data![1].id);
  await page.getByLabel("Custom question count").fill("6");
  await page.getByLabel("Duration in minutes").fill("1");
  await page.getByRole("button", { name: "Start mock examination", exact: true }).click();
  await page.waitForURL(/assessments\/[a-f0-9-]+$/);
  const expiringId = page.url().match(/assessments\/([a-f0-9-]+)$/)?.[1];
  expect(expiringId).toBeTruthy();
  await page.waitForURL(/results$/, { timeout: 85_000 });
  const expired = await owner.from("assessment_attempts").select("status").eq("id", expiringId!).single();
  expect(expired.error).toBeNull();
  expect(expired.data!.status).toBe("expired");
  const expiredRating = await owner.from("assessment_rating_snapshots").select("complete,overall_rating").eq("attempt_id", expiringId!).single();
  expect(expiredRating.error).toBeNull();
  expect(expiredRating.data).toMatchObject({ complete: false, overall_rating: null });
  const expiredQuestion = await owner.from("assessment_attempt_questions").select("id").eq("attempt_id", expiringId!).limit(1).single();
  expect(expiredQuestion.error).toBeNull();
  const lateResponse = await admin.rpc("save_assessment_response", { p_owner_id: ownerId, p_attempt_id: expiringId, p_attempt_question_id: expiredQuestion.data!.id, p_response_payload: "late synthetic response", p_is_flagged: false });
  expect(lateResponse.error).toBeNull();
  expect(lateResponse.data.ok).toBe(false);
  const unchanged = await owner.from("assessment_responses").select("response_payload").eq("attempt_id", expiringId!);
  expect(unchanged.error).toBeNull();
  expect((unchanged.data ?? []).every(row => row.response_payload === null)).toBe(true);
});
