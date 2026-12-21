import { expect, test, type Page } from "@playwright/test";

const enabled = process.env.ACADEMIC_REVIEW_E2E === "true";
const password = process.env.ACADEMIC_REVIEW_PASSWORD ?? "";
const authorEmail = process.env.ACADEMIC_REVIEW_AUTHOR_EMAIL ?? "";
const reviewerEmail = process.env.ACADEMIC_REVIEW_REVIEWER_EMAIL ?? "";
const publisherEmail = process.env.ACADEMIC_REVIEW_PUBLISHER_EMAIL ?? "";
const reviewerId = process.env.ACADEMIC_REVIEW_REVIEWER_ID ?? "";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.locator('input[name="password"]').first().fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test.skip(!enabled, "Requires an isolated Supabase workflow fixture and synthetic accounts.");

test("Review Studio exposes the independent lesson lifecycle to its authorized roles", async ({ page, context }) => {
  test.setTimeout(120_000);
  expect(password).not.toBe("");
  expect(authorEmail).not.toBe("");
  expect(reviewerEmail).not.toBe("");
  expect(publisherEmail).not.toBe("");
  expect(reviewerId).toMatch(/^[0-9a-f-]{36}$/i);

  await signIn(page, authorEmail);
  await page.goto("/review");
  await page.getByRole("link", { name: "Open Lesson Academic Review" }).click();
  const authorCard = page.locator("article").filter({ hasText: "Synthetic browser review lesson v2" }).first();
  await expect(authorCard).toBeVisible();
  await authorCard.getByRole("button", { name: "Submit draft for independent review" }).click();
  await expect(authorCard.getByText(/under review/)).toBeVisible();
  await expect(authorCard.getByRole("button", { name: "Approve revision" })).toHaveCount(0);

  await context.clearCookies();
  await signIn(page, publisherEmail);
  await page.goto("/lesson-review");
  const publisherCard = page.locator("article").filter({ hasText: "Synthetic browser review lesson v2" }).first();
  await expect(publisherCard).toBeVisible();
  await publisherCard.getByLabel("Assigned reviewer user ID").fill(reviewerId);
  await publisherCard.getByRole("button", { name: "Assign reviewer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Review decision recorded" })).toBeVisible();

  await context.clearCookies();
  await signIn(page, reviewerEmail);
  await page.goto("/lesson-review");
  const reviewerCard = page.locator("article").filter({ hasText: "Synthetic browser review lesson v2" }).first();
  await expect(reviewerCard.getByLabel("Decision rationale / feedback")).toBeVisible();
  await reviewerCard.getByLabel("Decision rationale / feedback").fill("Synthetic reviewer confirms exact revision and source linkage.");
  await reviewerCard.getByRole("button", { name: "Approve revision" }).click();
  await expect(reviewerCard.getByText(/approved/)).toBeVisible();

  await context.clearCookies();
  await signIn(page, publisherEmail);
  await page.goto("/lesson-review");
  const publishCard = page.locator("article").filter({ hasText: "Synthetic browser review lesson v2" }).first();
  await publishCard.getByRole("button", { name: "Publish approved revision" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Review decision recorded" })).toBeVisible();
  await expect(publishCard.getByText(/published/)).toBeVisible();
});
