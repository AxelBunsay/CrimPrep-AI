import { expect,test } from "@playwright/test";

const enabled=process.env.PHASE12_5_LOCAL_E2E==="true";

test.describe("Phase 12.5 enhanced review and flashcards",()=>{
 test.skip(!enabled,"Set PHASE12_5_LOCAL_E2E=true for authorized instance-A testing.");
 test("review strategies, flashcards, and mistake route work locally",async({browser})=>{
  test.setTimeout(180000);
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  const email=`phase125-${Date.now()}@example.test`;
  const password="Phase125!Synthetic123";
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Phase 12.5 Owner");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button",{name:"Create account"}).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/review");
  await expect(page.getByText("Review strategy")).toBeVisible();
  await page.getByText("Quick Quiz",{exact:true}).click();
  await expect(page.getByText("Quick Quiz",{exact:true}).first()).toBeVisible();

  await page.goto("/flashcards");
  await expect(page.getByRole("heading",{name:"Flashcard Review"})).toBeVisible();
  await page.getByLabel("New deck").fill("Criminology Recall");
  await page.getByRole("button",{name:"Create deck"}).click();
  await expect(page.getByText("Deck created",{exact:false}).or(page.getByText("Criminology Recall",{exact:true}).first())).toBeVisible();
  await page.getByRole("textbox",{name:"Front"}).fill("What protects the right to due process?");
  await page.getByRole("textbox",{name:"Back"}).fill("The Constitution and applicable due-process guarantees.");
  await page.getByRole("button",{name:"Add card"}).click();
  await expect(page.getByText("Flashcard saved",{exact:false}).or(page.getByText("What protects the right to due process?",{exact:true}))).toBeVisible();
  await expect(page.getByText("What protects the right to due process?",{exact:true}).first()).toBeVisible();
  await page.getByRole("button",{name:"Reveal answer"}).click();
  await expect(page.getByRole("paragraph").filter({hasText:"The Constitution and applicable due-process guarantees."}).first()).toBeVisible();
  await page.getByRole("button",{name:"Good"}).click();

  await page.goto("/mistakes");
  await expect(page.getByRole("heading",{name:"Mistake Review"})).toBeVisible();
  await context.close();
 });
});
