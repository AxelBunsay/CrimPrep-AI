import { expect, test } from "@playwright/test";

test("renders the CrimPrep AI landing page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Learn with purpose/i })).toBeVisible();
  await expect(page.getByText("Learn. Adapt. Achieve.")).toBeVisible();
  await expect(page.getByText("Structured review")).toBeVisible();
});
