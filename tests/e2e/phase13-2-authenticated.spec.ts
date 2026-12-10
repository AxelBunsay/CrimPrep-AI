import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const isolated = process.env.PHASE132_FRESH_TEST === "true" && url === "http://127.0.0.1:57021";
test.skip(!isolated, "Phase 13.2 authenticated acceptance is restricted to disposable instance b8e1.");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url ?? "http://127.0.0.1:57021", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "missing-test-service-key", options);
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "missing-test-publishable-key";
const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const password = `Phase132-${tag}-Aa1!`;
const learnerEmail = `phase132-learner-${tag}@example.test`;
const observerEmail = `phase132-observer-${tag}@example.test`;
const routes = [
  ["/dashboard", "Dashboard"],
  ["/subjects", "Subjects"],
  ["/library", "Library"],
  ["/tos", "PRC Coverage"],
  ["/review", "Review Studio"],
  ["/analytics", "Learning Analytics"],
  ["/rating", "Rating Simulator"],
  ["/mock-exams", "Mock Exams"],
  ["/question-quality", "Question QA"],
  ["/adaptive", "Adaptive Review"],
  ["/flashcards", "Flashcards"],
  ["/mistakes", "Mistake Review"],
  ["/settings", "Account Settings"],
  ["/notes", "Smart Notes"],
] as const;

async function register(page: Page, email: string, fullName: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(fullName);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("authenticated learner navigation and dashboard-to-analytics study journey", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const browserErrors: string[] = [];
  page.on("pageerror", error => browserErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") browserErrors.push(`${message.text()} (${message.location().url})`); });
  const observerPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  observerPage.on("pageerror", error => browserErrors.push(error.message));
  const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  expect(listed.error).toBeNull();
  const existingEmails = new Set(listed.data.users.map(user => user.email));
  expect(existingEmails.has(learnerEmail)).toBe(false);
  expect(existingEmails.has(observerEmail)).toBe(false);

  let learnerId = "";
  let observerId = "";
  let reviewSessionId = "";
  let attemptId = "";
  const owner = createClient(url!, publicKey, options);
  const observer = createClient(url!, publicKey, options);

  try {
    // Both isolated learner accounts use the application's public registration flow.
    await register(page, learnerEmail, "Phase 13.2 Synthetic Learner");
    await register(observerPage, observerEmail, "Phase 13.2 Synthetic Observer");
    const registered = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(registered.error).toBeNull();
    learnerId = registered.data.users.find(user => user.email === learnerEmail)?.id ?? "";
    observerId = registered.data.users.find(user => user.email === observerEmail)?.id ?? "";
    expect(learnerId).toBeTruthy();
    expect(observerId).toBeTruthy();

    // Confirm the normal sign-in path after registration, rather than relying on an admin-created session.
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.waitForURL(/\/login$/);
    await page.getByLabel("Email address").fill(learnerEmail);
    await page.getByLabel("Password", { exact: true }).first().fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/dashboard/);
    expect((await owner.auth.signInWithPassword({ email: learnerEmail, password })).error).toBeNull();
    expect((await observer.auth.signInWithPassword({ email: observerEmail, password })).error).toBeNull();

    // Visit every protected module once, then measure that rendered page at each requested size.
    for (const [route, label] of routes) {
      await page.setViewportSize({ width: 1440, height: 900 });
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), route).toBe(200);
      await expect(page.locator("h1").first(), `${route} heading`).toBeVisible();
      expect(new URL(page.url()).pathname, `${route} remains authenticated`).toBe(route);

      const reviewerOnly = route === "/question-quality";
      if (reviewerOnly) {
        await expect(page.getByText("Access is restricted to designated academic reviewers", { exact: false })).toBeVisible();
        expect(await page.locator('nav[aria-label="Main navigation"]').count()).toBe(0);
      } else {
        await page.waitForFunction(() => {
          const sidebar = document.querySelector("aside");
          return sidebar !== null && getComputedStyle(sidebar).position === "fixed";
        });
        const activeLinks = page.locator('nav[aria-label="Main navigation"] a[aria-current="page"]');
        await expect(activeLinks, `${route} has one active sidebar link`).toHaveCount(1);
        await expect(activeLinks).toHaveText(label);
      }

      for (const viewport of [
        { name: "desktop", width: 1440, height: 900 },
        { name: "tablet", width: 768, height: 1024 },
        { name: "mobile", width: 390, height: 844 },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.waitForTimeout(250); // Allow the shell's breakpoint margin transition to finish before measuring.
        const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
        expect(dimensions.width, `${route} horizontal overflow at ${viewport.name}`).toBeLessThanOrEqual(dimensions.clientWidth);
      }
    }

    // Check actual overflow containment at shorter heights in addition to the required viewports.
    await page.setViewportSize({ width: 1440, height: 620 });
    await page.goto("/dashboard");
    const desktopNav = page.locator('nav[aria-label="Main navigation"]');
    expect(await desktopNav.evaluate(element => getComputedStyle(element).overflowY)).toBe("auto");
    await expect(desktopNav.getByRole("link")).toHaveCount(14);
    const desktopScroll = await desktopNav.evaluate(element => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }));
    expect(desktopScroll.scrollHeight).toBeGreaterThan(desktopScroll.clientHeight);
    await desktopNav.evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(desktopNav.getByRole("link", { name: "Account Settings" })).toBeInViewport();

    // Mobile dialog focus entry, Tab containment, Escape, focus restoration and navigation-close behavior.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    const openButton = page.getByRole("button", { name: "Open navigation" });
    await openButton.click();
    const mobileDialog = page.getByRole("dialog", { name: "Mobile navigation" });
    await expect(mobileDialog).toBeVisible();
    await expect(openButton).toHaveAttribute("aria-expanded", "true");
    const mobilePanel = mobileDialog.locator("aside");
    const closeButton = mobilePanel.getByRole("button", { name: "Close navigation" });
    await expect(closeButton).toBeFocused();
    expect(await mobilePanel.evaluate(element => getComputedStyle(element).overflowY)).toBe("auto");
    const links = mobileDialog.getByRole("navigation", { name: "Mobile navigation links" }).getByRole("link");
    await expect(links.first()).toHaveAttribute("aria-current", "page");
    await closeButton.focus();
    await page.keyboard.press("Shift+Tab");
    expect(await mobileDialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await links.last().focus();
    await page.keyboard.press("Tab");
    expect(await mobileDialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(mobileDialog).toHaveCount(0);
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await expect(openButton).toBeFocused();
    await openButton.click();
    await mobileDialog.getByRole("navigation", { name: "Mobile navigation links" }).getByRole("link", { name: "Adaptive Review" }).click();
    await expect(page).toHaveURL(/\/adaptive$/);
    await expect(mobileDialog).toHaveCount(0);

    // Complete the supported student path using published lesson content and normal UI actions.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Adaptive Review" }).click();
    await expect(page).toHaveURL(/\/adaptive$/);
    await expect(page.getByRole("heading", { name: "Adaptive Review", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Open lesson", exact: true }).first().click();
    await expect(page).toHaveURL(/\/library\//);
    const coverageLink = page.getByRole("link", { name: "Back to subject coverage", exact: true });
    const subjectCode = new URL(page.url()).pathname.split("/")[2];
    await expect(coverageLink).toHaveAttribute("href", `/library/${subjectCode}`);
    await coverageLink.click();
    await expect(page).toHaveURL(new RegExp(`/library/${subjectCode}$`));
    await page.goBack();
    await expect(page.getByRole("button", { name: "Practice This Lesson", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Practice This Lesson", exact: true }).click();
    const practiceLink = page.getByRole("link", { name: "Open practice session", exact: true });
    await expect(practiceLink).toBeVisible();
    await practiceLink.click();
    await expect(page).toHaveURL(/\/review\/[a-f0-9-]+$/);
    reviewSessionId = page.url().split("/").at(-1) ?? "";
    await expect(page.getByRole("heading", { name: "Assessment modes" })).toBeVisible();
    await page.getByRole("button", { name: "Start Learning Mode", exact: true }).click();
    await expect(page).toHaveURL(/\/assessments\/[a-f0-9-]+$/);
    attemptId = page.url().split("/").at(-1) ?? "";
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const unanswered = page.getByRole("button", { name: /Question \d+, unanswered/ });
    expect(await unanswered.count()).toBeGreaterThan(0);
    await unanswered.last().click();
    await page.getByRole("button", { name: "Submit assessment", exact: true }).click();
    await page.getByRole("button", { name: "Confirm submission", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/assessments/${attemptId}/results$`));

    // Owner-only authorization: the second authenticated learner cannot read the first learner's session.
    const privateSession = await owner.from("review_sessions").select("id").eq("id", reviewSessionId).single();
    expect(privateSession.error).toBeNull();
    expect((await observer.from("review_sessions").select("id").eq("id", reviewSessionId)).data).toEqual([]);
    await observerPage.goto(`/assessments/${attemptId}`);
    await expect(observerPage).not.toHaveURL(new RegExp(attemptId));

    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Mistake Review" }).click();
    await expect(page).toHaveURL(/\/mistakes$/);
    await expect(page.getByRole("heading", { name: "Mistake Review", exact: true })).toBeVisible();
    await expect(page.getByText("Unanswered", { exact: true }).first()).toBeVisible();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Flashcards" }).click();
    await expect(page).toHaveURL(/\/flashcards$/);
    await page.getByLabel("New deck").fill(`Phase 13.2 acceptance ${tag}`);
    await page.getByRole("button", { name: "Create deck", exact: true }).click();
    await page.getByLabel("Front", { exact: true }).fill("Synthetic lesson recall prompt");
    await page.getByLabel("Back", { exact: true }).fill("Synthetic lesson recall answer");
    await page.getByRole("button", { name: "Add card", exact: true }).click();
    await expect(page.getByText("Flashcard saved.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reveal answer", exact: true }).click();
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Scheduled for");
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Learning Analytics" }).click();
    await expect(page).toHaveURL(/\/analytics$/);
    await expect(page.getByRole("heading", { name: "Learning analytics", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Learning Analytics" })).toHaveAttribute("aria-current", "page");

    expect(browserErrors).toEqual([]);
  } finally {
    await owner.auth.signOut();
    await observer.auth.signOut();
    await observerPage.close();
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (users.error) throw users.error;
    const exactTestUsers = users.data.users.filter(user => user.email === learnerEmail || user.email === observerEmail);
    for (const user of exactTestUsers) {
      const removed = await admin.auth.admin.deleteUser(user.id);
      if (removed.error) throw removed.error;
    }
    const remaining = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (remaining.error) throw remaining.error;
    expect(remaining.data.users.some(user => user.email === learnerEmail || user.email === observerEmail)).toBe(false);
  }
});
