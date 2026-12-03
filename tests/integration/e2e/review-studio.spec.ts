import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

const expectedRef = "wuotozejmcgnqclsdufx";
const testUrl = process.env.PHASE7_TEST_SUPABASE_URL ?? "";
const publishableKey = process.env.PHASE7_TEST_PUBLISHABLE_KEY ?? "";
const serviceRoleKey = process.env.PHASE7_TEST_SERVICE_ROLE_KEY ?? "";
const ownerAEmail = process.env.PHASE7_OWNER_A_EMAIL ?? "";
const ownerAPassword = process.env.PHASE7_OWNER_A_PASSWORD ?? "";
const ownerBEmail = process.env.PHASE7_OWNER_B_EMAIL ?? "";
const ownerBPassword = process.env.PHASE7_OWNER_B_PASSWORD ?? "";
const scenario = process.env.PHASE7_TEST_MOCK_SCENARIO ?? "success";
type GeneratedQuestionRow = {
  id: string;
  question_type: string;
  question_payload: Record<string, unknown>;
  source_chunk_ids: string[];
  pdf_pages: number[];
};

let projectMatches = false;
try {
  const parsed = new URL(testUrl);
  projectMatches = parsed.protocol === "https:" && parsed.hostname === `${expectedRef}.supabase.co`;
} catch {}

const enabled = process.env.NODE_ENV !== "production"
  && process.env.AI_ENABLED === "false"
  && process.env.PHASE7_E2E_ENABLED === "true"
  && projectMatches
  && Boolean(publishableKey && serviceRoleKey && ownerAEmail && ownerAPassword && ownerBEmail && ownerBPassword);

const runTag = `phase7-e2e-${Date.now()}-${randomUUID().slice(0, 8)}`;
let admin: SupabaseClient | null = null;
let ownerAId = "";
let savedQuota: { app_limit: number; user_limit: number; window_minutes: number; reservation_timeout_minutes: number } | null = null;
const suiteUsageAttemptIds: string[] = [];
const runStoragePaths: string[] = [];

function testAdmin() {
  if (!admin) throw new Error("Phase 7 test admin is not initialized.");
  return admin;
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function createSubjectAndTopic(page: Page, name: string) {
  const subjectName = `${runTag}-${name}`;
  const topicTitle = `${runTag}-${name}-topic`;
  await page.goto("/subjects");
  await page.getByLabel("Subject name").fill(subjectName);
  await page.getByRole("button", { name: "Create subject" }).click();
  await expect(page.getByRole("status")).toContainText("Subject created");

  const topicForm = page.locator("form").filter({ has: page.getByPlaceholder("Topic title") });
  await topicForm.locator('select[name="subjectId"]').selectOption({ label: subjectName });
  await topicForm.getByPlaceholder("Topic title").fill(topicTitle);
  await topicForm.getByRole("button", { name: "Add topic" }).click();
  await expect(topicForm.getByRole("status")).toContainText("Topic created");

  const subject = await testAdmin().from("subjects").select("id").eq("owner_id", ownerAId).eq("name", subjectName).single();
  const topic = await testAdmin().from("topics").select("id").eq("owner_id", ownerAId).eq("title", topicTitle).single();
  if (subject.error || topic.error || !subject.data || !topic.data) throw new Error("Could not resolve newly created synthetic coverage IDs.");
  return { subjectName, subjectId: subject.data.id, topicId: topic.data.id, topicTitle };
}

async function createTextMaterial(page: Page, subjectName: string, name: string, content = "Synthetic educational source: documented authority, narrow scope, and review are required concepts for this fictional procedure.") {
  const title = `${runTag}-${name}`;
  await page.goto("/library");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save material" }) });
  await form.locator('select[name="subjectId"]').selectOption({ label: subjectName });
  await form.locator('select[name="materialType"]').selectOption("text");
  await form.locator('input[name="title"]').fill(title);
  await form.locator('textarea[name="description"]').fill(content);
  await form.getByRole("button", { name: "Save material" }).click();
  await expect(form.getByRole("status")).toContainText("Material saved");

  const material = await testAdmin().from("materials").select("id").eq("owner_id", ownerAId).eq("title", title).single();
  if (material.error || !material.data) throw new Error("Could not resolve synthetic text material.");
  return { title, id: material.data.id };
}

function syntheticPdfBuffer() {
  const stream = "BT /F1 14 Tf 50 740 Td (Synthetic educational source supports documented authority and narrow scope with review.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

async function submitPdfMaterial(
  page: Page,
  subjectName: string,
  title: string,
  pdfFile: { name: string; buffer: Buffer } = { name: "synthetic-phase7.pdf", buffer: syntheticPdfBuffer() },
) {
  await page.goto("/library");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save material" }) });
  await form.locator('select[name="subjectId"]').selectOption({ label: subjectName });
  await form.locator('select[name="materialType"]').selectOption("pdf");
  await form.locator('input[name="title"]').fill(title);
  await form.locator('textarea[name="description"]').fill("Synthetic PDF source for integration testing.");
  await form.locator('input[type="file"]').setInputFiles({ ...pdfFile, mimeType: "application/pdf" });
  await form.getByRole("button", { name: "Save material" }).click();
  return form;
}

async function createPdfMaterialAndSection(page: Page, subjectName: string, topicTitle: string, sourceTag: string) {
  const title = `${runTag}-${sourceTag}-pdf-source`;
  const form = await submitPdfMaterial(page, subjectName, title);
  await expect(form.getByRole("status")).toContainText("Material saved");

  const material = await testAdmin().from("materials").select("id,storage_path").eq("owner_id", ownerAId).eq("title", title).single();
  if (material.error || !material.data) throw new Error("Could not resolve synthetic PDF material.");

  const chapterForm = page.locator("form").filter({ has: page.getByPlaceholder("Chapter title") });
  await chapterForm.locator('select[name="materialId"]').selectOption(material.data.id);
  await chapterForm.getByPlaceholder("Chapter title").fill(`${title}-chapter`);
  await chapterForm.locator('select[name="topicId"]').selectOption({ label: topicTitle });
  await chapterForm.locator('input[name="pdfPageStart"]').fill("1");
  await chapterForm.locator('input[name="pdfPageEnd"]').fill("1");
  await chapterForm.getByRole("button", { name: "Add chapter" }).click();
  await expect(chapterForm.getByRole("status")).toContainText("Chapter saved");

  const card = page.locator("article").filter({ hasText: title });
  const processingStartedAt = Date.now();
  await card.getByRole("button", { name: "Process PDF" }).click();
  await expect(card.getByText("ready", { exact: true })).toBeVisible({ timeout: 45_000 });
  console.log(`[phase10-measurement] syntheticPdfProcessingMs=${Date.now() - processingStartedAt}`);
  const section = await testAdmin().from("material_sections").select("id").eq("material_id", material.data.id).eq("owner_id", ownerAId).single();
  if (section.error || !section.data) throw new Error("Could not resolve PDF chapter fixture.");
  return { title, id: material.data.id, sectionId: section.data.id, storagePath: material.data.storage_path };
}

async function generate(page: Page, options: {
  subjectName: string; title: string; format: "quiz" | "essay" | "mixed";
  materialId?: string; sectionId?: string; topicId?: string; pageRange?: [number, number];
}) {
  await page.goto("/review");
  await page.getByLabel(options.subjectName, { exact: true }).check();
  await page.getByLabel("Session title").fill(options.title);
  const formatRadio = page.locator(`input[name="formatCard"][value="${options.format}"]`);
  await page.locator("label").filter({ has: formatRadio }).click();
  await expect(formatRadio).toBeChecked();
  if (options.materialId) await page.locator("#materialId").selectOption(options.materialId);
  if (options.sectionId) await page.locator("#sectionId").selectOption(options.sectionId);
  if (options.topicId) await page.locator("#topicId").selectOption(options.topicId);
  if (options.pageRange) {
    await page.locator('input[name="pdfPageStart"]').fill(String(options.pageRange[0]));
    await page.locator('input[name="pdfPageEnd"]').fill(String(options.pageRange[1]));
  }
  if (options.format !== "essay") {
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.locator("#objectiveCount").fill("2");
  }
  if (options.format !== "quiz") await page.locator("#essayCount").fill("1");
  const generateButton = page.getByRole("button", { name: "Generate Review" });
  await generateButton.click();
  await expect(page.getByRole("status")).toContainText("Review generated successfully", { timeout: 45_000 });

  const draftCard = page.locator("article").filter({ hasText: options.title });
  await Promise.all([
    page.waitForURL(/\/review\/[^/]+$/, { waitUntil: "commit" }),
    draftCard.getByRole("link", { name: "Open review" }).click(),
  ]);
  await expect(page.getByText("ready", { exact: true })).toBeVisible({ timeout: 15_000 });
  const session = await testAdmin().from("review_sessions").select("id").eq("owner_id", ownerAId).eq("title", options.title).single();
  if (session.error || !session.data) throw new Error("Generated review session was not persisted.");
  const job = await testAdmin().from("ai_generation_jobs").select("id,status,format,objective_count,essay_count").eq("owner_id", ownerAId).eq("review_session_id", session.data.id).single();
  if (job.error || !job.data) throw new Error("Generation job was not persisted.");
  const expectedObjective = options.format === "essay" ? 0 : 2;
  const expectedEssay = options.format === "quiz" ? 0 : 1;
  expect(job.data).toMatchObject({ status: "ready", format: options.format, objective_count: expectedObjective, essay_count: expectedEssay });
  const questions = await testAdmin().from("generated_questions").select("id,question_type,question_payload,source_chunk_ids,pdf_pages").eq("owner_id", ownerAId).eq("job_id", job.data.id);
  expect(questions.error).toBeNull();
  expect(questions.data).toHaveLength(expectedObjective + expectedEssay);
  expect(questions.data?.every((question) => question.source_chunk_ids.length > 0)).toBe(true);
  expect(questions.data?.every((question) => !/(correctAnswer|acceptedAlternatives|expectedKeyConcepts|criteria|explanation)/.test(JSON.stringify(question.question_payload)))).toBe(true);
  return {
    url: page.url(),
    sessionId: session.data.id,
    jobId: job.data.id,
    questions: (questions.data ?? []) as GeneratedQuestionRow[],
  };
}

async function setupSources(page: Page) {
  const sourceTag = randomUUID().slice(0, 8);
  const coverage = await createSubjectAndTopic(page, sourceTag);
  const text = await createTextMaterial(page, coverage.subjectName, `text-source-${sourceTag}`);
  const textChapter = `${text.title}-chapter`;
  const textChapterForm = page.locator("form").filter({ has: page.getByPlaceholder("Chapter title") });
  await textChapterForm.locator('select[name="materialId"]').selectOption(text.id);
  await textChapterForm.getByPlaceholder("Chapter title").fill(textChapter);
  await textChapterForm.locator('select[name="topicId"]').selectOption({ label: coverage.topicTitle });
  await textChapterForm.getByRole("button", { name: "Add chapter" }).click();
  await expect(textChapterForm.getByRole("status")).toContainText("Chapter saved");
  const textSection = await testAdmin().from("material_sections").select("id").eq("material_id", text.id).eq("owner_id", ownerAId).single();
  if (textSection.error || !textSection.data) throw new Error("Could not resolve text chapter fixture.");
  const pdf = await createPdfMaterialAndSection(page, coverage.subjectName, coverage.topicTitle, sourceTag);
  return { ...coverage, text, textSectionId: textSection.data.id, pdf };
}

const hasIntegrationEnv = enabled;

test.describe("Phase 7 isolated Review Studio integration", () => {
  test.skip(!hasIntegrationEnv, "Requires explicit CrimPrep-AI-Testing URL/ref, both test users, test keys, and AI_ENABLED=false.");
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    admin = createClient(testUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: users, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const ownerA = users?.users.find((user) => user.email === ownerAEmail);
    if (error || !ownerA) throw new Error("Configured Phase 7 test owner A was not found.");
    ownerAId = ownerA.id;
    const { data: quota, error: quotaError } = await admin.from("ai_quota_config").select("app_limit,user_limit,window_minutes,reservation_timeout_minutes").eq("id", true).single();
    if (quotaError || !quota) throw new Error("Test database quota configuration is missing.");
    savedQuota = quota;
  });

  test.afterAll(async () => {
    if (!admin || !ownerAId) return;
    if (runStoragePaths.length) {
      const uniquePaths = [...new Set(runStoragePaths)];
      const { error: storageCleanupError } = await admin.storage.from("review-materials").remove(uniquePaths);
      if (storageCleanupError) throw new Error("Could not remove run-scoped authenticated Storage API fixtures.");
      for (const path of uniquePaths) {
        const { data, error } = await admin.storage.from("review-materials").download(path);
        if (!error || data) throw new Error("A run-scoped authenticated Storage API fixture remains after cleanup.");
      }
    }

    const sessions = await admin.from("review_sessions").select("id").eq("owner_id", ownerAId).like("title", `${runTag}%`);
    const sessionIds = (sessions.data ?? []).map((row) => row.id);
    if (sessionIds.length) {
      const jobs = await admin.from("ai_generation_jobs").select("id").eq("owner_id", ownerAId).in("review_session_id", sessionIds);
      const jobIds = (jobs.data ?? []).map((row) => row.id);
      if (jobIds.length) {
        await admin.from("ai_provider_usage").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
        await admin.from("ai_usage_logs").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
        await admin.from("ai_cache").delete().eq("owner_id", ownerAId).in("job_id", jobIds);
      }
      await admin.from("review_sessions").delete().eq("owner_id", ownerAId).in("id", sessionIds);
    }

    const materials = await admin.from("materials").select("id,storage_path").eq("owner_id", ownerAId).like("title", `${runTag}%`);
    if (materials.error) throw new Error("Could not find run-scoped material fixtures for cleanup.");
    const paths = (materials.data ?? []).flatMap((material) => material.storage_path ? [material.storage_path] : []);
    if (paths.length) {
      const { error: materialStorageCleanupError } = await admin.storage.from("review-materials").remove(paths);
      if (materialStorageCleanupError) throw new Error("Could not remove run-scoped PDF material fixtures.");
      for (const path of paths) {
        const { data, error } = await admin.storage.from("review-materials").download(path);
        if (!error || data) throw new Error("A run-scoped PDF material remains in private Storage after cleanup.");
      }
    }
    const materialIds = (materials.data ?? []).map((material) => material.id);
    if (materialIds.length) {
      const { error: chunkCleanupError } = await admin.from("material_chunks").delete()
        .eq("owner_id", ownerAId).in("material_id", materialIds);
      if (chunkCleanupError) throw new Error("Could not remove run-scoped material chunks.");
      const { error: materialCleanupError } = await admin.from("materials").delete()
        .eq("owner_id", ownerAId).in("id", materialIds);
      if (materialCleanupError) throw new Error("Could not remove run-scoped material metadata.");
      const { data: remainingMaterials, error: remainingMaterialError } = await admin.from("materials").select("id")
        .eq("owner_id", ownerAId).in("id", materialIds);
      if (remainingMaterialError || remainingMaterials?.length) throw new Error("Run-scoped material metadata remains after cleanup.");
    }
    if (suiteUsageAttemptIds.length) {
      await admin.from("ai_usage_logs").delete().eq("owner_id", ownerAId).in("attempt_id", suiteUsageAttemptIds);
    }
    await admin.from("subjects").delete().eq("owner_id", ownerAId).like("name", `${runTag}%`);
    if (savedQuota) {
      const { error: restoreError } = await admin.from("ai_quota_config").update(savedQuota).eq("id", true);
      if (restoreError) throw new Error("Could not restore the original AI quota configuration.");
      const { data: restoredQuota, error: verifyError } = await admin.from("ai_quota_config")
        .select("app_limit,user_limit,window_minutes,reservation_timeout_minutes").eq("id", true).single();
      if (verifyError || !restoredQuota
        || restoredQuota.app_limit !== savedQuota.app_limit
        || restoredQuota.user_limit !== savedQuota.user_limit
        || restoredQuota.window_minutes !== savedQuota.window_minutes
        || restoredQuota.reservation_timeout_minutes !== savedQuota.reservation_timeout_minutes) {
        throw new Error("AI quota configuration does not match the pre-test snapshot.");
      }
    }
  });

  test("uploads a PDF to private Storage and saves its material metadata", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const coverage = await createSubjectAndTopic(page, randomUUID().slice(0, 8));
    const title = `${runTag}-pdf-upload-success`;
    const form = await submitPdfMaterial(page, coverage.subjectName, title);
    await expect(form.getByRole("status")).toContainText("Material saved");

    const material = await testAdmin().from("materials").select("id,storage_path").eq("owner_id", ownerAId).eq("title", title).single();
    expect(material.error).toBeNull();
    expect(material.data?.storage_path).toMatch(new RegExp(`^${ownerAId}/.*\\.pdf$`));
    const storedFile = await testAdmin().storage.from("review-materials").download(material.data!.storage_path!);
    expect(storedFile.error).toBeNull();
    expect(storedFile.data).not.toBeNull();
    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const ownerStoredFile = await ownerClient.storage.from("review-materials").download(material.data!.storage_path!);
    expect(ownerStoredFile.error).toBeNull();
    expect(ownerStoredFile.data).not.toBeNull();
  });

  test("enforces authenticated Storage API size, MIME, and owner boundaries", async () => {
    const ownerAClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerBClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const [ownerASignIn, ownerBSignIn] = await Promise.all([
      ownerAClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword }),
      ownerBClient.auth.signInWithPassword({ email: ownerBEmail, password: ownerBPassword }),
    ]);
    expect(ownerASignIn.error).toBeNull();
    expect(ownerBSignIn.error).toBeNull();

    const validPath = `${ownerAId}/${runTag}-storage-valid.pdf`;
    const oversizedPath = `${ownerAId}/${runTag}-storage-oversized.pdf`;
    const nonPdfPath = `${ownerAId}/${runTag}-storage-non-pdf.txt`;
    const crossOwnerWritePath = `${ownerAId}/${runTag}-storage-cross-owner.pdf`;

    const validUpload = await ownerAClient.storage.from("review-materials").upload(validPath, syntheticPdfBuffer(), {
      contentType: "application/pdf",
      upsert: false,
    });
    if (!validUpload.error) runStoragePaths.push(validPath);
    expect(validUpload.error).toBeNull();
    const ownerRead = await ownerAClient.storage.from("review-materials").download(validPath);
    expect(ownerRead.error).toBeNull();
    expect(ownerRead.data).not.toBeNull();
    const validBytes = Buffer.from(await ownerRead.data!.arrayBuffer());
    expect(validBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const oversizedPdf = Buffer.alloc(20 * 1024 * 1024 + 1, 0x20);
    oversizedPdf.write("%PDF-1.4\n", 0, "ascii");
    const oversizedUpload = await ownerAClient.storage.from("review-materials").upload(oversizedPath, oversizedPdf, {
      contentType: "application/pdf",
      upsert: false,
    });
    if (!oversizedUpload.error) runStoragePaths.push(oversizedPath);
    expect(oversizedUpload.error).not.toBeNull();

    const nonPdfUpload = await ownerAClient.storage.from("review-materials").upload(nonPdfPath, Buffer.from("synthetic text, not a PDF"), {
      contentType: "text/plain",
      upsert: false,
    });
    if (!nonPdfUpload.error) runStoragePaths.push(nonPdfPath);
    expect(nonPdfUpload.error).not.toBeNull();

    const crossOwnerUpload = await ownerBClient.storage.from("review-materials").upload(crossOwnerWritePath, syntheticPdfBuffer(), {
      contentType: "application/pdf",
      upsert: false,
    });
    if (!crossOwnerUpload.error) runStoragePaths.push(crossOwnerWritePath);
    expect(crossOwnerUpload.error).not.toBeNull();

    const crossOwnerRead = await ownerBClient.storage.from("review-materials").download(validPath);
    expect(crossOwnerRead.error).not.toBeNull();

    for (const rejectedPath of [oversizedPath, nonPdfPath, crossOwnerWritePath]) {
      const { data, error } = await testAdmin().storage.from("review-materials").download(rejectedPath);
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    }
  });

  test("rejects malformed PDF bytes after an application/pdf upload", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const coverage = await createSubjectAndTopic(page, randomUUID().slice(0, 8));
    const title = `${runTag}-malformed-pdf-content`;
    const form = await submitPdfMaterial(page, coverage.subjectName, title, {
      name: `${runTag}-malformed.pdf`,
      buffer: Buffer.from("This is not a PDF document."),
    });
    await expect(form.getByRole("status")).toContainText("Material saved");

    const material = await testAdmin().from("materials").select("id,storage_path")
      .eq("owner_id", ownerAId).eq("title", title).single();
    expect(material.error).toBeNull();
    expect(material.data?.storage_path).toBeTruthy();

    const card = page.locator("article").filter({ hasText: title });
    const processingStartedAt = Date.now();
    await card.getByRole("button", { name: "Process PDF" }).click();
    await expect(card.getByText("failed", { exact: true })).toBeVisible({ timeout: 30_000 });
    console.log(`[phase10-measurement] malformedPdfRejectionMs=${Date.now() - processingStartedAt}`);

    const ownerClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerSignIn.error).toBeNull();
    const chunks = await ownerClient.from("material_chunks").select("id")
      .eq("owner_id", ownerAId).eq("material_id", material.data!.id);
    expect(chunks.error).toBeNull();
    expect(chunks.data).toEqual([]);
  });

  test("keeps authenticated core routes responsive and accessible across viewports", async ({ page }) => {
    test.setTimeout(180_000);
    await login(page, ownerAEmail, ownerAPassword);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const routes = [
      { path: "/dashboard", heading: /^Good to see you/ },
      { path: "/subjects", heading: /Subjects|Study subjects/i },
      { path: "/library", heading: "Books and materials" },
      { path: "/review", heading: "Create a review session" },
      { path: "/analytics", heading: "Learning analytics" },
    ] as const;
    const viewports = [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ];
    const measurements: Array<Record<string, number | string>> = [];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const route of routes) {
        const startedAt = Date.now();
        const response = await page.goto(route.path);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole("heading", { name: route.heading }).first()).toBeVisible();
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        });
        const audit = await page.evaluate(() => {
          const fields = [...document.querySelectorAll("input:not([type='hidden']), select, textarea")];
          const unlabeledFields = fields.filter((field) =>
            !field.getAttribute("aria-label")
            && !field.getAttribute("aria-labelledby")
            && (!("labels" in field) || !(field as HTMLInputElement).labels?.length),
          ).map((field) => `${field.tagName.toLowerCase()}#${field.id || field.getAttribute("name") || "unnamed"}`);
          const unlabeledButtons = [...document.querySelectorAll("button")].filter((button) =>
            !button.getAttribute("aria-label")
            && !button.getAttribute("aria-labelledby")
            && !button.textContent?.trim(),
          ).length;
          const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
          return {
            language: document.documentElement.lang,
            mainCount: document.querySelectorAll("main").length,
            headingCount: document.querySelectorAll("h1").length,
            unlabeledFields,
            unlabeledButtons,
            missingImageAlt: document.querySelectorAll("img:not([alt])").length,
            contentWidth: document.documentElement.scrollWidth,
            viewportWidth: window.innerWidth,
            overflowingElements: [...document.querySelectorAll("*")].flatMap((element) => {
              const rect = element.getBoundingClientRect();
              return rect.right > window.innerWidth + 1
                ? [`${element.tagName.toLowerCase()}#${element.id || ""}.${typeof element.className === "string" ? element.className.split(" ").slice(0, 3).join(".") : ""}`]
                : [];
            }).slice(0, 8),
            responseStartMs: Math.round(navigation.responseStart),
            domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
            loadEventMs: Math.round(navigation.loadEventEnd),
          };
        });

        expect(audit.language).toBe("en");
        expect(audit.mainCount).toBe(1);
        expect(audit.headingCount).toBe(1);
        expect(audit.unlabeledFields).toEqual([]);
        expect(audit.unlabeledButtons).toBe(0);
        expect(audit.missingImageAlt).toBe(0);
        expect(
          audit.contentWidth,
          `${route.path} at ${viewport.width}px overflows: ${audit.overflowingElements.join(", ")}`,
        ).toBeLessThanOrEqual(audit.viewportWidth);
        measurements.push({
          path: route.path,
          width: viewport.width,
          browserElapsedMs: Date.now() - startedAt,
          responseStartMs: audit.responseStartMs,
          domContentLoadedMs: audit.domContentLoadedMs,
          loadEventMs: audit.loadEventMs,
        });
      }

      if (viewport.width < 1024) {
        await page.getByRole("button", { name: "Open navigation" }).click();
        await expect(page.getByRole("dialog", { name: "Mobile navigation" })).toBeVisible();
        await expect(page.getByRole("navigation").getByRole("link", { name: "Learning Analytics" })).toBeVisible();
        await page.getByRole("button", { name: "Close navigation" }).last().click();
        await expect(page.getByRole("dialog", { name: "Mobile navigation" })).toHaveCount(0);
      } else {
        await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
      }
    }

    expect(pageErrors).toEqual([]);
    console.log(`[phase10-measurement] authenticatedRouteLoads=${JSON.stringify(measurements)}`);
  });

  test("reports a failed PDF Storage upload without saving material metadata", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const coverage = await createSubjectAndTopic(page, randomUUID().slice(0, 8));
    const title = `${runTag}-pdf-upload-failure`;
    await page.route("**/storage/v1/object/review-materials/**", (route) => route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ statusCode: "403", error: "Synthetic upload denial", message: "Synthetic Storage failure" }),
    }));

    const form = await submitPdfMaterial(page, coverage.subjectName, title);
    await expect(form.getByRole("alert")).toContainText("Could not upload the PDF.");
    await expect(form.getByRole("button", { name: "Save material" })).toBeEnabled();
    const material = await testAdmin().from("materials").select("id").eq("owner_id", ownerAId).eq("title", title);
    expect(material.error).toBeNull();
    expect(material.data).toEqual([]);
  });

  test("generates quiz, essay, mixed, PDF-only, text-only, and combined-source reviews", async ({ page, browser }) => {
    test.setTimeout(240_000);
    await login(page, ownerAEmail, ownerAPassword);
    const sources = await setupSources(page);

    const quiz = await generate(page, {
      subjectName: sources.subjectName,
      title: `${runTag}-quiz-text-topic`,
      format: "quiz",
      materialId: sources.text.id,
      sectionId: sources.textSectionId,
      topicId: sources.topicId,
    });
    expect(quiz.url).toContain("/review/");
    expect(quiz.questions.every((question) => question.pdf_pages.length === 0)).toBe(true);

    const essay = await generate(page, {
      subjectName: sources.subjectName,
      title: `${runTag}-essay-pdf-page`,
      format: "essay",
      materialId: sources.pdf.id,
      sectionId: sources.pdf.sectionId,
      topicId: sources.topicId,
      pageRange: [1, 1],
    });
    expect(essay.url).toContain("/review/");
    expect(essay.questions.every((question) => question.pdf_pages.length > 0 && question.pdf_pages.every((pageNumber) => pageNumber === 1))).toBe(true);

    const mixed = await generate(page, {
      subjectName: sources.subjectName,
      title: `${runTag}-mixed-combined`,
      format: "mixed",
      topicId: sources.topicId,
    });
    expect(mixed.url).toContain("/review/");
    expect(mixed.questions.some((question) => question.pdf_pages.length > 0)).toBe(true);
    expect(mixed.questions.some((question) => question.pdf_pages.length === 0)).toBe(true);

    const ownerAClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerASignIn = await ownerAClient.auth.signInWithPassword({ email: ownerAEmail, password: ownerAPassword });
    expect(ownerASignIn.error).toBeNull();
    const protectedAnswers = await ownerAClient.from("generated_question_answers").select("question_id");
    expect(protectedAnswers.error).not.toBeNull();

    const ownerBClient = createClient(testUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ownerBSignIn = await ownerBClient.auth.signInWithPassword({ email: ownerBEmail, password: ownerBPassword });
    expect(ownerBSignIn.error).toBeNull();
    const crossOwnerQuestions = await ownerBClient.from("generated_questions").select("id").eq("job_id", mixed.jobId);
    expect(crossOwnerQuestions.error).toBeNull();
    expect(crossOwnerQuestions.data).toEqual([]);
    const crossOwnerMaterials = await ownerBClient.from("materials").select("id").eq("id", sources.pdf.id);
    expect(crossOwnerMaterials.error).toBeNull();
    expect(crossOwnerMaterials.data).toEqual([]);
    const crossOwnerCache = await ownerBClient.from("ai_cache").select("id").eq("job_id", mixed.jobId);
    expect(crossOwnerCache.error).toBeNull();
    expect(crossOwnerCache.data).toEqual([]);
    const crossOwnerStorage = await ownerBClient.storage.from("review-materials").download(sources.pdf.storagePath);
    expect(crossOwnerStorage.error).not.toBeNull();

    const ownerBContext = await browser.newContext();
    const bPage = await ownerBContext.newPage();
    await login(bPage, ownerBEmail, ownerBPassword);
    await bPage.goto(mixed.url, { waitUntil: "domcontentloaded" });
    await expect(bPage).toHaveURL(/\/review$/);
    await expect(bPage.getByRole("heading", { name: `${runTag}-mixed-combined` })).toHaveCount(0);
    await ownerBContext.close();
  });

  test("rejects insufficient text/page coverage without creating a job", async ({ page }) => {
    await login(page, ownerAEmail, ownerAPassword);
    const sources = await setupSources(page);
    await page.goto("/review");
    await page.getByLabel(sources.subjectName, { exact: true }).check();
    await page.getByLabel("Session title").fill(`${runTag}-invalid-coverage`);
    await page.locator("#materialId").selectOption(sources.text.id);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.locator('input[name="pdfPageStart"]').fill("1");
    await page.getByRole("button", { name: "Generate Review" }).click();
    await expect(page.getByRole("status")).toContainText("PDF page ranges require a selected PDF");
    const sessions = await testAdmin().from("review_sessions").select("id").eq("owner_id", ownerAId).eq("title", `${runTag}-invalid-coverage`);
    expect(sessions.data).toEqual([]);
  });

  test("reports quota exhaustion without calling the mock provider", async ({ page }) => {
    test.skip(scenario !== "success", "Run this scenario with the success mock fixture.");
    await login(page, ownerAEmail, ownerAPassword);
    const sources = await setupSources(page);
    const currentCount = await testAdmin().from("ai_usage_logs").select("id", { count: "exact", head: true })
      .in("status", ["reserved", "settled", "failed"])
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if (currentCount.error) throw new Error("Cannot set test quota window.");
    const seedAttemptId = randomUUID();
    const { error: seedError } = await testAdmin().from("ai_usage_logs").insert({
      owner_id: ownerAId, provider: "phase7-test-seed", status: "settled", attempt_id: seedAttemptId, request_units: 1,
    });
    if (seedError) throw new Error("Cannot seed isolated test quota.");
    suiteUsageAttemptIds.push(seedAttemptId);
    const quotaCount = Math.max(1, (currentCount.count ?? 0) + 1);
    const { error: quotaUpdateError } = await testAdmin().from("ai_quota_config").update({ app_limit: quotaCount, user_limit: 100 }).eq("id", true);
    if (quotaUpdateError) throw new Error("Cannot update isolated test quota.");
    const { data: configuredQuota, error: configuredQuotaError } = await testAdmin().from("ai_quota_config").select("app_limit").eq("id", true).single();
    if (configuredQuotaError || configuredQuota?.app_limit !== quotaCount) throw new Error("Isolated quota limit was not applied.");
    try {
      await page.goto("/review");
      await page.getByLabel(sources.subjectName, { exact: true }).check();
      await page.getByLabel("Session title").fill(`${runTag}-quota-exhausted`);
      await page.getByLabel("Multiple choice", { exact: true }).check();
      await page.getByRole("button", { name: "Generate Review" }).click();
      await expect(page.getByRole("status")).toContainText("Quota exhausted", { timeout: 45_000 });
    } finally {
      if (savedQuota) await testAdmin().from("ai_quota_config").update(savedQuota).eq("id", true);
    }
  });

  test("persists a failed job without partial question rows", async ({ page }) => {
    test.skip(scenario !== "failure", "Run this scenario with PHASE7_TEST_MOCK_SCENARIO=failure.");
    await login(page, ownerAEmail, ownerAPassword);
    const sources = await setupSources(page);
    await page.goto("/review");
    await page.getByLabel(sources.subjectName, { exact: true }).check();
    await page.getByLabel("Session title").fill(`${runTag}-mock-failure`);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.getByRole("button", { name: "Generate Review" }).click();
    await expect(page.getByRole("status")).toContainText("did not complete successfully", { timeout: 30_000 });
    const session = await testAdmin().from("review_sessions").select("id").eq("owner_id", ownerAId).eq("title", `${runTag}-mock-failure`).single();
    const job = await testAdmin().from("ai_generation_jobs").select("id,status").eq("owner_id", ownerAId).eq("review_session_id", session.data?.id).single();
    expect(job.data?.status).toBe("failed");
    const questions = await testAdmin().from("generated_questions").select("id").eq("owner_id", ownerAId).eq("job_id", job.data!.id);
    expect(questions.data).toEqual([]);
  });

  test("times out and cancels the mock request without leaving a generating job", async ({ page }) => {
    test.skip(scenario !== "timeout", "Run this scenario with PHASE7_TEST_MOCK_SCENARIO=timeout.");
    await login(page, ownerAEmail, ownerAPassword);
    const sources = await setupSources(page);
    await page.goto("/review");
    await page.getByLabel(sources.subjectName, { exact: true }).check();
    await page.getByLabel("Session title").fill(`${runTag}-mock-timeout`);
    await page.getByLabel("Multiple choice", { exact: true }).check();
    await page.getByRole("button", { name: "Generate Review" }).click();
    await expect(page.getByRole("status")).toContainText("did not complete successfully", { timeout: 30_000 });
    const session = await testAdmin().from("review_sessions").select("id").eq("owner_id", ownerAId).eq("title", `${runTag}-mock-timeout`).single();
    const job = await testAdmin().from("ai_generation_jobs").select("id,status").eq("owner_id", ownerAId).eq("review_session_id", session.data?.id).single();
    expect(job.data?.status).toBe("failed");
  });
});
