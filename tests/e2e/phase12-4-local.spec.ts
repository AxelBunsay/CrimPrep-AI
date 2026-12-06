import { expect, test } from "@playwright/test";

const enabled = process.env.PHASE12_4_LOCAL_E2E === "true";

test.describe("Phase 12.4 Bloom and PQF local integration", () => {
  test.skip(!enabled, "Set PHASE12_4_LOCAL_E2E=true for authorized instance-A Phase 12.4 testing.");

  test("Bloom filter, lesson metadata, and cognitive analytics render", async ({ browser }) => {
    test.setTimeout(180_000);
    const email = `phase124-${Date.now()}@example.test`;
    const password = "Phase12.4!Synthetic123";
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Phase 12.4 Owner");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/dashboard/);

    await page.goto("/review");
    await page.getByRole("button", { name: "PRC TOS Review" }).click();
    await expect(page.getByText("Bloom cognitive-level filter")).toBeVisible();
    await page.locator('input[name="bloomLevelId"]').first().check();
    await expect(page.getByText(/Requested cognitive levels: 1/)).toBeVisible();

    await page.goto("/library");
    await expect(page.getByRole("heading", { name: "Books and materials" })).toBeVisible();

    await page.goto("/analytics");
    await expect(page.getByRole("heading", { name: "Bloom cognitive-level performance" })).toBeVisible();
    await expect(page.getByText("Remembering")).toBeVisible();
    await expect(page.getByText("Creating")).toBeVisible();

    await context.close();
  });
});
