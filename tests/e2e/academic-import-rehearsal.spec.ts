import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

const url = "http://127.0.0.1:58421";
const enabled = process.env.ACADEMIC_IMPORT_REHEARSAL === "true"
  && process.env.PHASE127_FRESH_TEST === "true"
  && process.env.NEXT_PUBLIC_SUPABASE_URL === url
  && process.env.AI_ENABLED === "false";

test.skip(!enabled, "Restricted to the disposable academic import stack on port 58421.");

test("synthetic learner registers and opens a published lesson practice", async ({ page }) => {
  test.setTimeout(90_000);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Disposable service key is required for fixture cleanup.");
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tag = randomUUID();
  const email = `academic-import-browser-${tag}@example.invalid`;
  const password = `Academic-${tag}-A1!`;
  let sessionId: string | undefined;
  try {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Synthetic Academic Learner");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await page.waitForURL(/dashboard|login\?registered=verify-email/);
    if (!page.url().includes("/dashboard")) {
      await page.goto("/login");
      await page.getByLabel("Email address").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/dashboard/);
    }

    const { data: lessons, error: lessonError } = await admin.from("learning_lessons")
      .select("id,title,slug,module_id").eq("status", "published")
      .eq("verification_status", "verified").limit(1);
    expect(lessonError).toBeNull();
    expect(lessons?.length).toBe(1);
    const { data: module, error: moduleError } = await admin.from("learning_modules")
      .select("coverage_area_id").eq("id", lessons![0].module_id).single();
    expect(moduleError).toBeNull();
    const { data: area, error: areaError } = await admin.from("learning_coverage_areas")
      .select("slug,blueprint_subject_id").eq("id", module!.coverage_area_id).single();
    expect(areaError).toBeNull();
    const { data: subject, error: subjectError } = await admin.from("exam_blueprint_subjects")
      .select("subject_code").eq("id", area!.blueprint_subject_id).single();
    expect(subjectError).toBeNull();

    const lessonPath = `/library/${subject!.subject_code}/${area!.slug}/${lessons![0].slug}`;
    const lessonResponse = await page.goto(lessonPath);
    expect(lessonResponse?.status(), `lesson route ended at ${page.url()}`).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${lessonPath}$`));
    await expect(page.getByRole("heading", { name: lessons![0].title, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Practice This Lesson", exact: true }).click();
    const open = page.getByRole("link", { name: "Open practice session", exact: true });
    await expect(open).toBeVisible();
    await open.click();
    await page.waitForURL(/\/review\/[a-f0-9-]+$/);
    sessionId = page.url().split("/").pop();
  } finally {
    if (sessionId) await admin.from("review_sessions").delete().eq("id", sessionId);
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const user = users.data?.users.find((item) => item.email === email);
    if (user) await admin.auth.admin.deleteUser(user.id);
  }
});
