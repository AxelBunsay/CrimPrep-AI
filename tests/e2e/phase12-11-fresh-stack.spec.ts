import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
test.skip(process.env.PHASE1211_FRESH_TEST !== "true" || url !== "http://127.0.0.1:57021", "Fresh-stack registration, access, storage and learning acceptance is restricted to disposable instance b8e1.");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url ?? "http://127.0.0.1:57021", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "missing-test-service-key", options);
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "missing-test-publishable-key";
const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const email = `fresh-${tag}@example.test`;
const password = `Fresh-${tag}-A1!`;

test("independent registration, login, owner isolation, private Storage and Learning Mode", async ({ page }) => {
  let ownerId = "";
  let observerId = "";
  let sessionId = "";
  let objectPath = "";
  const owner = createClient(url!, publicKey, options);
  const observer = createClient(url!, publicKey, options);
  try {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Fresh Stack Learner");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await page.waitForURL(/dashboard|login\?registered=verify-email/);

    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(listed.error).toBeNull();
    const created = listed.data.users.find(user => user.email === email);
    expect(created, "registration creates the account in the isolated Auth service").toBeTruthy();
    ownerId = created!.id;
    if (!created!.email_confirmed_at) {
      const confirmed = await admin.auth.admin.updateUserById(ownerId, { email_confirm: true });
      expect(confirmed.error).toBeNull();
    }

    const second = await admin.auth.admin.createUser({ email: `observer-${tag}@example.test`, password, email_confirm: true });
    expect(second.error).toBeNull();
    observerId = second.data.user!.id;
    expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await observer.auth.signInWithPassword({ email: `observer-${tag}@example.test`, password })).error).toBeNull();

    if (!/dashboard/.test(page.url())) {
      await page.goto("/login");
      await page.getByLabel("Email address").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/dashboard/);
    }

    const [subjects, areas, modules, lessons] = await Promise.all([
      admin.from("exam_blueprint_subjects").select("id,subject_code"),
      admin.from("learning_coverage_areas").select("id,blueprint_subject_id,slug"),
      admin.from("learning_modules").select("id,coverage_area_id,status"),
      admin.from("learning_lessons").select("id,module_id,slug,title,status,verification_status").eq("status", "published").eq("verification_status", "verified"),
    ]);
    for (const result of [subjects, areas, modules, lessons]) expect(result.error).toBeNull();
    const lesson = lessons.data!.find(item => {
      const lessonModule = modules.data!.find(row => row.id === item.module_id && row.status === "published");
      return Boolean(lessonModule && areas.data!.some(area => area.id === lessonModule.coverage_area_id) && subjects.data!.some(subject => areas.data!.some(area => area.blueprint_subject_id === subject.id && lessonModule.coverage_area_id === area.id)));
    });
    expect(lesson).toBeTruthy();
    const lessonModule = modules.data!.find(row => row.id === lesson!.module_id)!;
    const area = areas.data!.find(row => row.id === lessonModule.coverage_area_id)!;
    const subject = subjects.data!.find(row => row.id === area.blueprint_subject_id)!;
    await page.goto(`/library/${subject.subject_code}/${area.slug}/${lesson!.slug}`);
    await expect(page.getByRole("heading", { name: lesson!.title, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Practice This Lesson", exact: true }).click();
    await expect(page.getByRole("link", { name: "Open practice session", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Open practice session", exact: true }).click();
    await page.waitForURL(/review\/[a-f0-9-]+$/);
    sessionId = page.url().split("/").pop()!;

    const owned = await owner.from("review_sessions").select("id,owner_id,title").eq("id", sessionId).single();
    expect(owned.error).toBeNull();
    expect(owned.data!.owner_id).toBe(ownerId);
    expect((await observer.from("review_sessions").select("id").eq("id", sessionId)).data).toEqual([]);
    await expect(page.getByText(/Pre-authored built-in lesson practice/)).toBeVisible();

    const buckets = await admin.storage.listBuckets();
    expect(buckets.error).toBeNull();
    const smartNotes = buckets.data!.find(bucket => bucket.id === "smart-notes");
    expect(smartNotes).toBeTruthy();
    expect(smartNotes!.public).toBe(false);
    objectPath = `${ownerId}/phase1211-${tag}.png`;
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ZkAAAAASUVORK5CYII=", "base64"));
    const uploaded = await owner.storage.from("smart-notes").upload(objectPath, png, { contentType: "image/png" });
    expect(uploaded.error).toBeNull();
    const downloaded = await owner.storage.from("smart-notes").download(objectPath);
    expect(downloaded.error).toBeNull();
    expect(downloaded.data?.size).toBeGreaterThan(0);
    const crossAccount = await observer.storage.from("smart-notes").download(objectPath);
    expect(crossAccount.data).toBeNull();
    expect(crossAccount.error).not.toBeNull();
  } finally {
    if (objectPath) {
      const removed = await admin.storage.from("smart-notes").remove([objectPath]);
      if (removed.error) throw removed.error;
    }
    if (sessionId && ownerId) {
      const removed = await admin.from("review_sessions").delete().eq("id", sessionId).eq("owner_id", ownerId);
      if (removed.error) throw removed.error;
    }
    await owner.auth.signOut();
    await observer.auth.signOut();
    for (const id of [ownerId, observerId].filter(Boolean)) {
      const removed = await admin.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
    }
  }
});
