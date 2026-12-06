import { expect, test } from "@playwright/test";

const enabled = process.env.PHASE12_3_LOCAL_E2E === "true";

test.describe("Phase 12.3 local competency integration", () => {
  test.skip(!enabled, "Set PHASE12_3_LOCAL_E2E=true for authorized instance-A competency testing.");

  test("PRC coverage, competency selection, draft provenance, and cross-account isolation", async ({ browser }) => {
    test.setTimeout(180_000);
    const password = "Phase12.3!Synthetic123";
    const ownerAEmail = `phase123-a-${Date.now()}@example.test`;
    const ownerBEmail = `phase123-b-${Date.now()}@example.test`;

    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();
    await pageA.goto("/register");
    await pageA.getByLabel("Full name").fill("Phase 12.3 Owner A");
    await pageA.getByLabel("Email address").fill(ownerAEmail);
    await pageA.getByLabel("Password", { exact: true }).fill(password);
    await pageA.getByLabel("Confirm password").fill(password);
    await pageA.getByRole("button", { name: "Create account" }).click();
    await pageA.waitForURL(/\/dashboard/);

    await pageA.goto("/tos");
    await expect(pageA.getByRole("heading", { name: "PRC Table of Specifications" })).toBeVisible();
    await expect(pageA.getByText("Coverage areas and competencies")).toBeVisible();
    await expect(pageA.getByText(/37 application-defined/i).first()).not.toBeVisible();

    await pageA.goto("/review");
    await pageA.getByRole("button", { name: "PRC TOS Review" }).click();
    await pageA.getByRole("checkbox", { name: /Criminal Law and Jurisprudence/ }).check();
    await expect(pageA.getByText("Competency selection")).toBeVisible();
    await pageA.getByLabel("Session title").fill("Phase 12.3 Competency Draft");
    await expect(pageA.locator('input[name="tosCompetencyId"]').first()).toBeAttached({ timeout: 30_000 });
    await pageA.locator('input[name="tosCompetencyId"]').first().check();
    await pageA.getByLabel("Multiple choice", { exact: true }).check();
    await pageA.getByRole("button", { name: "Save review draft" }).click();
    await expect(pageA.getByText(/PRC TOS review draft saved/i)).toBeVisible();

    const contextB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await contextB.newPage();
    await pageB.goto("/register");
    await pageB.getByLabel("Full name").fill("Phase 12.3 Owner B");
    await pageB.getByLabel("Email address").fill(ownerBEmail);
    await pageB.getByLabel("Password", { exact: true }).fill(password);
    await pageB.getByLabel("Confirm password").fill(password);
    await pageB.getByRole("button", { name: "Create account" }).click();
    await pageB.waitForURL(/\/dashboard/);
    await pageB.goto("/review");
    await expect(pageB.getByText("Phase 12.3 Competency Draft")).toHaveCount(0);
    await pageB.goto("/tos");
    await expect(pageB.getByRole("heading", { name: "PRC Table of Specifications" })).toBeVisible();

    await pageA.screenshot({
      path: "C:/Users/Axel Stephan Bunsay/.copilot/session-state/9e6da798-711d-401e-b34b-7b6b408c3e47/files/phase12-3-desktop.png",
      fullPage: true,
    });
    await pageB.screenshot({
      path: "C:/Users/Axel Stephan Bunsay/.copilot/session-state/9e6da798-711d-401e-b34b-7b6b408c3e47/files/phase12-3-mobile.png",
      fullPage: true,
    });

    await contextB.close();
    await contextA.close();
  });
});
