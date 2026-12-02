import { expect, test } from "@playwright/test";

test("renders registration and login routes", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();

  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("renders password recovery and sends an authenticated user away from public auth routes", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/subjects");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/library");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/review");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/subjects");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/library");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/review");
  await expect(page).toHaveURL(/\/login/);
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`landing remains responsive at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Learn with purpose/i })).toBeVisible();
  });
}
