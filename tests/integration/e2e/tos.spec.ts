import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { allocateTosQuestions } from "../../../src/lib/tos/allocation";

const expectedRef = "wuotozejmcgnqclsdufx";
const testUrl = process.env.PHASE7_TEST_SUPABASE_URL ?? "";
const publishableKey = process.env.PHASE7_TEST_PUBLISHABLE_KEY ?? "";
const serviceRoleKey = process.env.PHASE7_TEST_SERVICE_ROLE_KEY ?? "";
const ownerAEmail = process.env.PHASE7_OWNER_A_EMAIL ?? "";
const ownerAPassword = process.env.PHASE7_OWNER_A_PASSWORD ?? "";
const ownerBEmail = process.env.PHASE7_OWNER_B_EMAIL ?? "";
const ownerBPassword = process.env.PHASE7_OWNER_B_PASSWORD ?? "";
const runTag = `phase75-e2e-${Date.now()}-${randomUUID().slice(0, 8)}`;
const enabled = process.env.NODE_ENV !== "production"
  && process.env.AI_ENABLED === "false"
  && process.env.PHASE7_E2E_ENABLED === "true"
  && Boolean(publishableKey && serviceRoleKey && ownerAEmail && ownerAPassword && ownerBEmail && ownerBPassword)
  && (() => {
    try {
      const url = new URL(testUrl);
      return url.protocol === "https:" && url.hostname === `${expectedRef}.supabase.co`;
    } catch {
      return false;
    }
  })();

let admin: SupabaseClient | null = null;
let ownerDataClient: SupabaseClient | null = null;
let schemaReady = false;
let ownerAId = "";
let ownerBId = "";
let blueprintId = "";
let subjectRows: Array<{ id: string; subject_code: string; official_name: string; weight_percentage: number; sort_order: number }> = [];
const createdSubjectIds: string[] = [];
const createdMaterialIds: string[] = [];
const materialIdBySubject = new Map<string, string>();
const sourceChunkIdsBySubject = new Map<string, Set<string>>();

function adminClient() {
  if (!admin) throw new Error("Phase 7.5 test admin is unavailable.");
  return admin;
}

function authenticatedOwnerClient() {
  if (!ownerDataClient) throw new Error("Phase 7.5 authenticated owner client is unavailable.");
  return ownerDataClient;
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test.describe("Phase 7.5 PRC TOS integration", () => {
  test.skip(!enabled, "Requires Phase 7 test accounts, AI_ENABLED=false, and the exact CrimPrep-AI-Testing endpoint.");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    admin = createClient(testUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw new Error("Could not verify existing Phase 7 account identities.");
    ownerAId = users.users.find((user) => user.email?.toLowerCase() === ownerAEmail.toLowerCase())?.id ?? "";
    ownerBId = users.users.find((user) => user.email?.toLowerCase() === ownerBEmail.toLowerCase())?.id ?? "";
    if (!ownerAId || !ownerBId) throw new Error("Configured synthetic Phase 7 test accounts are missing.");

    ownerDataClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerDataClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    if (ownerSignIn.error) throw new Error("Could not authenticate the isolated TOS fixture owner.");

    const blueprintResult = await admin.from("exam_blueprints").select("id")
      .eq("blueprint_code", "PRC_LEC").eq("status", "active").maybeSingle();
    if (blueprintResult.error?.code === "PGRST205" || blueprintResult.error?.code === "42P01") return;
    if (blueprintResult.error) throw new Error("Could not inspect the isolated PRC TOS schema.");
    if (!blueprintResult.data) return;
    blueprintId = blueprintResult.data.id;
    const subjectResult = await admin.from("exam_blueprint_subjects")
      .select("id,subject_code,official_name,weight_percentage,sort_order")
      .eq("blueprint_id", blueprintId).order("sort_order");
    if (subjectResult.error) throw new Error("Could not load the active TOS subject areas.");
    subjectRows = (subjectResult.data ?? []).map((subject) => ({
      ...subject,
      weight_percentage: Number(subject.weight_percentage),
      sort_order: Number(subject.sort_order),
    }));
    if (subjectRows.length !== 6 || subjectRows.reduce((sum, subject) => sum + subject.weight_percentage, 0) !== 100) {
      throw new Error("The active PRC blueprint must have six subject areas totaling 100 percent.");
    }
    schemaReady = true;

    const { data: studySubject, error: studySubjectError } = await authenticatedOwnerClient().from("subjects").insert({
      owner_id: ownerAId,
      name: `${runTag}-study-subject`,
      description: "Synthetic Phase 7.5 test fixture.",
    }).select("id").single();
    if (studySubjectError || !studySubject) {
      throw new Error(`Could not create an isolated TOS study subject: ${studySubjectError?.message ?? "no row returned"}`);
    }
    createdSubjectIds.push(studySubject.id);

    for (const [index, officialSubject] of subjectRows.entries()) {
      const { data: material, error: materialError } = await authenticatedOwnerClient().from("materials").insert({
        owner_id: ownerAId,
        subject_id: studySubject.id,
        title: `${runTag}-material-${index}`,
        description: "Synthetic educational source for TOS integration testing.",
        material_type: "text",
        processing_status: "ready",
      }).select("id").single();
      if (materialError || !material) throw new Error("Could not create an isolated TOS material fixture.");
      createdMaterialIds.push(material.id);
      materialIdBySubject.set(officialSubject.id, material.id);
      const { data: chunk, error: chunkError } = await authenticatedOwnerClient().from("material_chunks").insert({
        owner_id: ownerAId,
        material_id: material.id,
        content: `Synthetic source for ${officialSubject.official_name}: documented authority, ethical conduct, prevention, accountability, and review are study concepts.`,
        chunk_index: 0,
        pdf_page_start: null,
        pdf_page_end: null,
      }).select("id").single();
      if (chunkError || !chunk) throw new Error("Could not create an isolated TOS source chunk.");

      const { error: mappingError } = await authenticatedOwnerClient().from("user_material_tos_mappings").insert({
        owner_id: ownerAId,
        material_id: material.id,
        blueprint_id: blueprintId,
        blueprint_subject_id: officialSubject.id,
        competency_id: null,
      });
      if (mappingError) throw new Error("Could not create the owner-scoped TOS material mapping fixture.");
      sourceChunkIdsBySubject.set(officialSubject.id, new Set([chunk.id]));
    }
  });

  test.afterAll(async () => {
    if (!admin || !ownerAId) return;
    const sessions = await admin.from("review_sessions").select("id").eq("owner_id", ownerAId).like("title", `${runTag}%`);
    const sessionIds = (sessions.data ?? []).map((session) => session.id);
    if (sessionIds.length) {
      const jobs = await admin.from("ai_generation_jobs").select("id").eq("owner_id", ownerAId).in("review_session_id", sessionIds);
      const jobIds = (jobs.data ?? []).map((job) => job.id);
      if (jobIds.length) {
        await admin.from("ai_usage_logs").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
        await admin.from("ai_provider_usage").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
        await admin.from("ai_cache").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
      }
      await admin.from("review_sessions").delete().eq("owner_id", ownerAId).in("id", sessionIds);
    }
    if (createdMaterialIds.length) {
      await authenticatedOwnerClient().from("user_material_tos_mappings").delete().eq("owner_id", ownerAId).in("material_id", createdMaterialIds);
      await authenticatedOwnerClient().from("material_chunks").delete().eq("owner_id", ownerAId).in("material_id", createdMaterialIds);
      await authenticatedOwnerClient().from("materials").delete().eq("owner_id", ownerAId).in("id", createdMaterialIds);
    }
    if (createdSubjectIds.length) {
      await authenticatedOwnerClient().from("subjects").delete().eq("owner_id", ownerAId).in("id", createdSubjectIds);
    }
  });

  test("coverage dashboard either displays official verified weights or a safe pending-migration state", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    await page.goto("/tos");
    if (!schemaReady) {
      await expect(page.getByRole("heading", { name: "Blueprint data is not installed" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue with Custom Review" })).toBeVisible();
      return;
    }
    await expect(page.getByRole("heading", { name: "PRC Table of Specifications" })).toBeVisible();
    for (const subject of subjectRows) {
      await expect(page.getByRole("row", { name: new RegExp(`${subject.official_name}.*${subject.weight_percentage}%`) })).toBeVisible();
    }
  });

  test("keeps official references read-only and material mappings owner-isolated", async () => {
    test.skip(!schemaReady, "Apply the reviewed Phase 7.5 migration in the isolated test project to run database-backed TOS assertions.");
    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const ownerMapping = await ownerClient.from("user_material_tos_mappings").select("id").eq("material_id", createdMaterialIds[0]);
    expect(ownerMapping.error).toBeNull();
    expect(ownerMapping.data).toHaveLength(1);

    const otherOwnerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const otherOwnerSignIn = await otherOwnerClient.auth.signInWithPassword({ email: ownerBEmail, password: ownerBPassword });
    expect(otherOwnerSignIn.error).toBeNull();
    const hiddenMapping = await otherOwnerClient.from("user_material_tos_mappings").select("id").eq("id", ownerMapping.data![0].id);
    expect(hiddenMapping.error).toBeNull();
    expect(hiddenMapping.data).toEqual([]);
    const crossOwnerWrite = await otherOwnerClient.from("user_material_tos_mappings").insert({
      owner_id: ownerBId,
      material_id: createdMaterialIds[0],
      blueprint_id: blueprintId,
      blueprint_subject_id: subjectRows[0].id,
      competency_id: null,
    });
    expect(crossOwnerWrite.error).not.toBeNull();
    const deniedReferenceWrite = await otherOwnerClient.from("exam_blueprints").update({ title: "unauthorized" }).eq("id", blueprintId);
    expect(deniedReferenceWrite.error).not.toBeNull();
  });

  test("saves a version-pinned TOS draft whose allocations conserve requested counts", async ({ page }) => {
    test.skip(!schemaReady, "Apply the reviewed Phase 7.5 migration in the isolated test project to run TOS draft assertions.");
    await login(page, ownerAEmail, ownerAPassword);
    await page.goto("/review");
    await page.getByRole("button", { name: "PRC TOS Review" }).click();
    await page.locator('input[name="tosSubjectId"]').nth(0).check();
    await page.locator('input[name="tosSubjectId"]').nth(1).check();
    await page.getByLabel("Session title").fill(`${runTag}-draft`);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.locator("#objectiveCount").fill("3");
    await page.locator("#essayCount").fill("2");
    await page.getByRole("button", { name: "Save review draft" }).click();
    await expect(page.getByRole("status")).toContainText("PRC TOS review draft saved", { timeout: 60_000 });

    const { data: session, error: sessionError } = await adminClient().from("review_sessions")
      .select("id,review_mode,exam_blueprint_id,objective_count,essay_count")
      .eq("owner_id", ownerAId).eq("title", `${runTag}-draft`).single();
    expect(sessionError).toBeNull();
    expect(session).toMatchObject({ review_mode: "prc_tos", exam_blueprint_id: blueprintId, objective_count: 3, essay_count: 2 });
    const { data: allocations, error: allocationError } = await adminClient().from("review_session_tos_subjects")
      .select("allocated_objective_count,allocated_essay_count")
      .eq("review_session_id", session!.id);
    expect(allocationError).toBeNull();
    expect(allocations?.reduce((sum, allocation) => sum + allocation.allocated_objective_count, 0)).toBe(3);
    expect(allocations?.reduce((sum, allocation) => sum + allocation.allocated_essay_count, 0)).toBe(2);
  });

  test("generates source-grounded questions in deterministic TOS allocations", async ({ page }) => {
    test.skip(!schemaReady, "Apply the reviewed Phase 7.5 migration in the isolated test project to run TOS mock generation.");
    await login(page, ownerAEmail, ownerAPassword);
    await page.goto("/review");
    await page.getByRole("button", { name: "PRC TOS Review" }).click();
    await page.getByRole("button", { name: "Select all weighted areas" }).click();
    await page.getByLabel("Session title").fill(`${runTag}-weighted-mock`);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.locator("#objectiveCount").fill("7");
    await page.locator("#essayCount").fill("3");
    await page.getByRole("button", { name: "Generate Review" }).click();
    const status = page.getByRole("status");
    await expect(status).toContainText(/TOS-aligned practice questions generated|TOS generation did not complete successfully/, { timeout: 60_000 });
    const { data: session, error: sessionError } = await adminClient().from("review_sessions").select("id,exam_blueprint_id")
      .eq("owner_id", ownerAId).eq("title", `${runTag}-weighted-mock`).single();
    expect(sessionError).toBeNull();
    expect(session?.exam_blueprint_id).toBe(blueprintId);
    const { data: job, error: jobError } = await adminClient().from("ai_generation_jobs").select("id,status,error_message,configuration_fingerprint")
      .eq("owner_id", ownerAId).eq("review_session_id", session!.id).single();
    expect(jobError).toBeNull();
    expect(job?.status, job?.error_message ?? "TOS generation returned no diagnostic").toBe("ready");
    await expect(status).toContainText("TOS-aligned practice questions generated");
    const { data: questions, error: questionsError } = await adminClient().from("generated_questions")
      .select("id,question_type,blueprint_subject_id,source_chunk_ids")
      .eq("owner_id", ownerAId).eq("job_id", job!.id);
    expect(questionsError).toBeNull();
    expect(questions).toHaveLength(10);

    const expected = allocateTosQuestions(7, 3, subjectRows.map((subject) => ({
      id: subject.id,
      weightPercentage: subject.weight_percentage,
      sortOrder: subject.sort_order,
    })));
    const { data: storedAllocations, error: storedAllocationError } = await adminClient().from("review_session_tos_subjects")
      .select("blueprint_id,blueprint_subject_id,allocated_objective_count,allocated_essay_count,sort_order")
      .eq("review_session_id", session!.id).order("sort_order");
    expect(storedAllocationError).toBeNull();
    expect(storedAllocations).toEqual(expected.map((allocation) => ({
      blueprint_id: blueprintId,
      blueprint_subject_id: allocation.id,
      allocated_objective_count: allocation.allocatedObjectiveCount,
      allocated_essay_count: allocation.allocatedEssayCount,
      sort_order: allocation.sortOrder,
    })));
    for (const allocation of expected) {
      const allocatedQuestions = questions!.filter((question) => question.blueprint_subject_id === allocation.id);
      expect(allocatedQuestions.filter((question) => question.question_type !== "essay")).toHaveLength(allocation.allocatedObjectiveCount);
      expect(allocatedQuestions.filter((question) => question.question_type === "essay")).toHaveLength(allocation.allocatedEssayCount);
      const allowedChunks = sourceChunkIdsBySubject.get(allocation.id) ?? new Set<string>();
      expect(allocatedQuestions.every((question) => question.source_chunk_ids.every((chunkId: string) => allowedChunks.has(chunkId)))).toBe(true);
    }

    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const protectedAnswers = await ownerClient.from("generated_question_answers").select("question_id");
    expect(protectedAnswers.error).not.toBeNull();

    await page.goto("/review");
    await page.getByRole("button", { name: "PRC TOS Review" }).click();
    await page.getByRole("button", { name: "Select all weighted areas" }).click();
    await page.getByLabel("Session title").fill(`${runTag}-weighted-duplicate`);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.locator("#objectiveCount").fill("7");
    await page.locator("#essayCount").fill("3");
    await page.getByRole("button", { name: "Generate Review" }).click();
    await expect(page.getByRole("status")).toContainText("This TOS practice set already exists", { timeout: 60_000 });
    const duplicateSession = await adminClient().from("review_sessions").select("id")
      .eq("owner_id", ownerAId).eq("title", `${runTag}-weighted-duplicate`);
    expect(duplicateSession.data).toEqual([]);
  });

  test("rejects weighted generation when a selected area has no mapped source coverage", async ({ page }) => {
    test.skip(!schemaReady, "Apply the reviewed Phase 7.5 migration in the isolated test project to run TOS source-coverage assertions.");
    const admin = adminClient();
    const { data: mappings, error: mappingReadError } = await admin.from("user_material_tos_mappings")
      .select("id,material_id,blueprint_subject_id")
      .eq("owner_id", ownerAId)
      .eq("blueprint_id", blueprintId);
    expect(mappingReadError).toBeNull();
    const isolatedMapping = subjectRows.map((subject) => ({
      subject,
      materialId: materialIdBySubject.get(subject.id),
    })).find(({ subject, materialId }) => {
      const areaMappings = (mappings ?? []).filter((mapping) => mapping.blueprint_subject_id === subject.id);
      return materialId && areaMappings.length === 1 && areaMappings[0].material_id === materialId;
    });
    if (!isolatedMapping?.materialId) {
      test.skip(true, "No single-mapping fixture area is available without touching existing user mappings.");
      return;
    }

    const { error: deleteError } = await admin.from("user_material_tos_mappings").delete()
      .eq("owner_id", ownerAId)
      .eq("material_id", isolatedMapping.materialId)
      .eq("blueprint_subject_id", isolatedMapping!.subject.id);
    expect(deleteError).toBeNull();
    try {
      await login(page, ownerAEmail, ownerAPassword);
      await page.goto("/review");
      await page.getByRole("button", { name: "PRC TOS Review" }).click();
      await page.getByRole("button", { name: "Select all weighted areas" }).click();
      await page.getByLabel("Session title").fill(`${runTag}-missing-source`);
      await page.getByLabel("Multiple choice", { exact: true }).check();
      await page.locator("#objectiveCount").fill("7");
      await page.locator("#essayCount").fill("3");
      await expect(page.locator('p[role="alert"]')).toContainText("Some selected areas need ready, mapped study materials");
      await page.getByRole("button", { name: "Generate Review" }).click();
      await expect(page.getByRole("status")).toContainText("Missing ready source coverage", { timeout: 15_000 });
      const sessions = await admin.from("review_sessions").select("id")
        .eq("owner_id", ownerAId).eq("title", `${runTag}-missing-source`);
      expect(sessions.data).toEqual([]);
    } finally {
      await admin.from("user_material_tos_mappings").insert({
        owner_id: ownerAId,
        material_id: isolatedMapping.materialId,
        blueprint_id: blueprintId,
        blueprint_subject_id: isolatedMapping!.subject.id,
        competency_id: null,
      });
    }
  });
});
