import { expect, test } from "@playwright/test";

const enabled = process.env.SMART_NOTES_LOCAL_E2E === "true";

test.describe("Phase 12.2E local Smart Notes", () => {
  test.skip(!enabled, "Set SMART_NOTES_LOCAL_E2E=true for an authorized local instance-A run.");

  test("manual notes, private upload, local OCR, approval, revision, and isolation", async ({ browser }) => {
    test.setTimeout(180_000);
    const ownerAEmail = `phase12e-a-${Date.now()}@example.test`;
    const ownerBEmail = `phase12e-b-${Date.now()}@example.test`;
    const password = "Phase12e!Synthetic123";

    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await contextA.newPage();
    await pageA.goto("/register");
    await pageA.getByLabel("Full name").fill("Phase 12 Owner A");
    await pageA.getByLabel("Email address").fill(ownerAEmail);
    await pageA.getByLabel("Password", { exact: true }).fill(password);
    await pageA.getByLabel("Confirm password").fill(password);
    await pageA.getByRole("button", { name: "Create account" }).click();
    await pageA.waitForURL(/\/dashboard/);

    await pageA.goto("/notes");
    await pageA.getByLabel("New note title").fill("Local OCR Criminal Law Sample");
    await pageA.getByLabel("Manual text").fill("Criminal Law: intent, conspiracy, and unlawful acts.");
    await pageA.getByRole("button", { name: "Create manual note" }).click();
    await expect(pageA.getByText("Local OCR Criminal Law Sample")).toBeVisible();

    const samplePath = "C:/Users/Axel Stephan Bunsay/.copilot/session-state/9e6da798-711d-401e-b34b-7b6b408c3e47/files/smart-notes-synthetic-handwriting.png";
    await pageA.locator('input[type="file"][multiple]').setInputFiles(samplePath);
    await expect(pageA.getByText(/Page 1/)).toBeVisible({ timeout: 30_000 });
    await expect(pageA.getByText(/OCR:/)).toBeVisible();

    await pageA.getByText("I consent to local processing").click();
    await pageA.getByRole("button", { name: "Recognize / retry" }).click();
    await expect(pageA.getByText(/Local handwriting recognition|recognition completed|OCR: completed/i).first()).toBeVisible({ timeout: 180_000 });

    const editor = pageA.getByLabel("Editable transcription");
    await expect(editor).toBeVisible();
    await editor.fill("Criminal Law: intent, conspiracy, and unlawful acts.\nFilipino notes: parusang multa at pagkakulong.");
    await pageA.getByRole("button", { name: "Save revision" }).click();
    await expect(pageA.getByText(/Note saved|Autosaved draft/i).first()).toBeVisible();
    await pageA.getByRole("button", { name: "Approve note" }).click();
    await expect(pageA.getByText(/Note approved|approved/i).first()).toBeVisible();
    await pageA.screenshot({
      path: "C:/Users/Axel Stephan Bunsay/.copilot/session-state/9e6da798-711d-401e-b34b-7b6b408c3e47/files/phase12e-smart-notes-editor.png",
      fullPage: true,
    });

    const contextB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageB = await contextB.newPage();
    await pageB.goto("/register");
    await pageB.getByLabel("Full name").fill("Phase 12 Owner B");
    await pageB.getByLabel("Email address").fill(ownerBEmail);
    await pageB.getByLabel("Password", { exact: true }).fill(password);
    await pageB.getByLabel("Confirm password").fill(password);
    await pageB.getByRole("button", { name: "Create account" }).click();
    await pageB.waitForURL(/\/dashboard/);
    await pageB.goto("/notes");
    await expect(pageB.getByText("Local OCR Criminal Law Sample")).toHaveCount(0);
    await pageB.screenshot({
      path: "C:/Users/Axel Stephan Bunsay/.copilot/session-state/9e6da798-711d-401e-b34b-7b6b408c3e47/files/phase12e-smart-notes-mobile.png",
      fullPage: true,
    });

    await contextB.close();
    await contextA.close();
  });
});
