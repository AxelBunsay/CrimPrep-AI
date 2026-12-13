import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const enabled = process.env.PHASE136_RESTORED_UAT === "true" && url === "http://127.0.0.1:58090";
test.skip(!enabled, "Restored-stack UAT requires the explicit local 58090 target allowlist.");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url ?? "http://127.0.0.1:58090", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "missing-test-service-key", options);
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "missing-test-publishable-key";
const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = `Phase136-${tag}-Aa1!`;
const learnerEmail = `phase136-learner-${tag}@example.test`;
const observerEmail = `phase136-observer-${tag}@example.test`;

async function register(page: Page, email: string, name: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
}

test("restored-stack authenticated UAT: PRC, navigation, Smart Notes isolation, and logout", async ({ browser, page }) => {
  test.setTimeout(45_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const observerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const observerPage = await observerContext.newPage();
  let ownerId = "";
  let observerId = "";
  const ownerClient = createClient(url!, publishableKey, options);
  const observerClient = createClient(url!, publishableKey, options);

  try {
    await register(page, learnerEmail, "Phase 13.6 Synthetic Learner");
    await register(observerPage, observerEmail, "Phase 13.6 Synthetic Observer");
    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(listed.error).toBeNull();
    ownerId = listed.data.users.find(user => user.email === learnerEmail)?.id ?? "";
    observerId = listed.data.users.find(user => user.email === observerEmail)?.id ?? "";
    expect(ownerId).toBeTruthy();
    expect(observerId).toBeTruthy();
    expect((await ownerClient.auth.signInWithPassword({ email: learnerEmail, password })).error).toBeNull();
    expect((await observerClient.auth.signInWithPassword({ email: observerEmail, password })).error).toBeNull();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expect(page.getByRole("button", { name: "Open Next.js Dev Tools" })).toHaveCount(0);
    await expect(page.getByText("Student Workspace", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Logout", exact: true })).toHaveCount(0);
    const mainNav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(mainNav.getByRole("link", { name: "Account Settings" })).toHaveCount(0);

    // UAT-001: actual authenticated page response, all subjects and weights, 37 areas and 15 sources.
    await page.goto("/tos");
    await expect(page.getByRole("heading", { name: "PRC Table of Specifications" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    const subjectRows = page.locator('section[aria-labelledby="subject-coverage-heading"] tbody tr');
    await expect(subjectRows).toHaveCount(6);
    const weights = await subjectRows.locator("td:nth-child(2)").allTextContents();
    expect(weights.reduce((sum, value) => sum + Number(value.replace("%", "").trim()), 0)).toBe(100);
    await expect(page.locator('section[aria-labelledby="competency-heading"] article')).toHaveCount(37);
    await expect(page.locator('section[aria-labelledby="tos-sources-heading"] li')).toHaveCount(15);
    await page.reload();
    await expect(subjectRows).toHaveCount(6);

    // The TOS-enabled Review Studio path is available to an authenticated learner.
    await page.goto("/review");
    const prcMode = page.getByRole("button", { name: "PRC TOS Review", exact: true });
    await expect(prcMode).toBeEnabled();
    await prcMode.click();
    await expect(page.getByText("PRC TOS mode is unavailable.", { exact: false })).toHaveCount(0);
    await page.goto("/tos");
    await expect(subjectRows).toHaveCount(6);

    // Private notes are visible to their owner and absent from the second account.
    await page.goto("/notes");
    const noteTitle = `Phase 13.6 private note ${tag}`;
    await page.getByLabel("New note title").fill(noteTitle);
    await page.getByLabel("Manual text").fill("Synthetic owner-private study material.");
    await page.getByRole("button", { name: "Create manual note" }).click();
    await expect(page.getByText(noteTitle)).toBeVisible();
    await observerPage.goto("/notes");
    await expect(observerPage.getByText(noteTitle)).toHaveCount(0);
    expect((await observerClient.from("smart_notes").select("id").eq("owner_id", ownerId)).data).toEqual([]);

    // Direct profile navigation, settings active state, and logout placement.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    const profile = page.locator('aside.hidden a[href="/settings"]');
    await expect(profile).toHaveAttribute("aria-label", /Account Settings for Phase 13\.6 Synthetic Learner/);
    await expect(profile.locator("span.rounded-full")).toHaveCount(1);
    await expect(profile.locator("svg")).toHaveCount(0);
    await expect(page.getByRole("menu")).toHaveCount(0);
    await profile.click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.locator('aside.hidden a[href="/settings"][aria-current="page"]').first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Logout", exact: true })).toHaveCount(1);
    const sessionSection = page.getByRole("region", { name: "Session" });
    await expect(sessionSection.getByRole("button", { name: "Logout", exact: true })).toBeVisible();
    const settingsMain = page.getByRole("heading", { name: "Settings", exact: true }).locator("xpath=ancestor::main[1]");
    await expect(settingsMain.locator("section").last()).toHaveAttribute("aria-labelledby", "session-heading");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await page.locator('aside.hidden a[href="/settings"]').first().click();
    await expect(page).toHaveURL(/\/settings$/);

    // Tablet and mobile menu keyboard behavior, profile navigation and viewport overflow.
    for (const viewport of [{ width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const trigger = page.getByRole("button", { name: "Open navigation" });
      await expect(trigger).toBeVisible();
      await trigger.click({ timeout: 8_000 });
      const dialog = page.getByRole("dialog", { name: "Mobile navigation" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link", { name: /Account Settings for Phase 13\.6 Synthetic Learner/ })).toBeVisible();
      const close = dialog.locator("aside").getByRole("button", { name: "Close navigation" });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.locator("aside").locator(":focus")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await dialog.getByRole("link", { name: /Account Settings for Phase 13\.6 Synthetic Learner/ }).click();
      await expect(page).toHaveURL(/\/settings$/, { timeout: 8_000 });
      await expect(dialog).toHaveCount(0);
      const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(dimensions.width).toBeLessThanOrEqual(dimensions.client);
    }

    // Logout terminates the browser session and protected routes return to login.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Logout", exact: true }).click({ timeout: 8_000 });
    await page.waitForURL(/\/login$/, { timeout: 8_000 });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  } finally {
    await ownerClient.auth.signOut();
    await observerClient.auth.signOut();
    await observerContext.close();
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (users.error) throw users.error;
    for (const user of users.data.users.filter(item => item.id === ownerId || item.id === observerId)) {
      const removed = await admin.auth.admin.deleteUser(user.id);
      if (removed.error) throw removed.error;
    }
    const verify = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (verify.error) throw verify.error;
    expect(verify.data.users.some(item => item.id === ownerId || item.id === observerId)).toBe(false);
  }
});

test("synthetic registration and password recovery complete through the local email callback", async ({ page }) => {
  test.setTimeout(60_000);
  const email = `phase136-recovery-${tag}@example.test`;
  const recoveryPassword = `Phase136-Recovered-${tag}-Bb2!`;
  let userId = "";
  const callbackRedirectHosts: Array<Promise<string>> = [];
  page.on("response", response => {
    const requestUrl = new URL(response.url());
    if (requestUrl.pathname !== "/auth/callback") return;
    callbackRedirectHosts.push(response.headerValue("location").then(location => location ? new URL(location, response.url()).host : ""));
  });
  try {
    await register(page, email, "Phase 13.6 Synthetic Recovery");
    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(listed.error).toBeNull();
    userId = listed.data.users.find(user => user.email === email)?.id ?? "";
    expect(userId).toBeTruthy();

    // Local Auth auto-confirms registrations; recovery must still use the configured local email callback.
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.waitForURL(/\/login$/);
    await page.goto("/forgot-password", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send recovery link" }).click();
    await expect(page.getByRole("status")).toContainText("If an account exists for that email, a recovery link has been sent.");

    let messageId = "";
    const deadline = Date.now() + 10_000;
    while (!messageId && Date.now() < deadline) {
      const response = await page.request.get("http://127.0.0.1:58092/api/v1/messages");
      if (response.ok()) {
        const payload = await response.json() as { messages?: Array<{ ID: string; To?: Array<{ Address?: string }> }> };
        messageId = payload.messages?.find(message => message.To?.some(recipient => recipient.Address?.toLowerCase() === email.toLowerCase()))?.ID ?? "";
      }
      if (!messageId) await page.waitForTimeout(250);
    }
    expect(Boolean(messageId)).toBe(true);
    const messageResponse = await page.request.get(`http://127.0.0.1:58092/api/v1/message/${encodeURIComponent(messageId)}`);
    expect(messageResponse.ok()).toBe(true);
    const message = await messageResponse.json() as { Text?: string; HTML?: string | string[] };
    const messageBody = `${message.Text ?? ""}\n${Array.isArray(message.HTML) ? message.HTML.join("\n") : message.HTML ?? ""}`;
    const verificationUrl = messageBody.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/i)?.[0]?.replaceAll("&amp;", "&");
    expect(Boolean(verificationUrl)).toBe(true);
    const callback = new URL(verificationUrl!);
    expect(callback.origin).toBe("http://127.0.0.1:58090");
    const emailRedirect = callback.searchParams.get("redirect_to");
    const emailRedirectUrl = emailRedirect ? new URL(emailRedirect) : null;
    expect(emailRedirectUrl?.origin).toBe("http://127.0.0.1:3000");
    await page.goto(verificationUrl!, { waitUntil: "domcontentloaded" });
    expect(await Promise.all(callbackRedirectHosts)).toContain("127.0.0.1:3000");
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/update-password");
    await page.getByLabel("New password", { exact: true }).fill(recoveryPassword);
    await page.getByLabel("Confirm new password").fill(recoveryPassword);
    await page.getByRole("button", { name: "Update password" }).click();
    await page.waitForURL(/\/dashboard/);
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.waitForURL(/\/login$/);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(recoveryPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/dashboard/);
  } finally {
    if (userId) {
      const removed = await admin.auth.admin.deleteUser(userId);
      if (removed.error) throw removed.error;
      const verify = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (verify.error) throw verify.error;
      expect(verify.data.users.some(user => user.id === userId)).toBe(false);
    }
  }
});
