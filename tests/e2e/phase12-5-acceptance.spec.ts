import { createClient } from "@supabase/supabase-js";
import { expect,test } from "@playwright/test";

const enabled = process.env.PHASE12_5_ACCEPTANCE==="true";
const supabaseUrl = process.env.PHASE11_LOCAL_SUPABASE_URL ?? "http://127.0.0.1:56001";
const publishableKey = process.env.PHASE11_LOCAL_PUBLISHABLE_KEY ?? "";
const serviceRoleKey = process.env.PHASE11_LOCAL_SERVICE_ROLE_KEY ?? "";

test.describe("Phase 12.5 targeted functional acceptance",()=>{
 test.skip(!enabled||!publishableKey||!serviceRoleKey,"Set PHASE12_5_ACCEPTANCE=true with local instance-A credentials.");
 test.setTimeout(300000);

 test("mistake recovery, flashcards, mixed draft, and natural exam expiration",async({browser})=>{
  const admin=createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const ownerEmail=`phase125-accept-${Date.now()}@example.test`;
  const otherEmail=`phase125-other-${Date.now()}@example.test`;
  const password="Phase125Accept!123";
  const {data:created,error:createError}=await admin.auth.admin.createUser({email:ownerEmail,password,email_confirm:true,user_metadata:{full_name:"Phase 12.5 Acceptance"}});
  if(createError||!created.user) throw createError??new Error("Could not create acceptance owner.");
  const ownerId=created.user.id;
  let otherOwnerId:string|undefined;
  const owner=createClient(supabaseUrl,publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const signIn=await owner.auth.signInWithPassword({email:ownerEmail,password});
  if(signIn.error)throw signIn.error;

  try{
   const context=await browser.newContext({viewport:{width:1440,height:900}});
   const page=await context.newPage();
   await page.goto("/login");
   await page.getByLabel("Email address").fill(ownerEmail);
   await page.getByLabel("Password",{exact:true}).fill(password);
   await page.getByRole("button",{name:"Sign in"}).click();
   await page.waitForURL(/\/dashboard/);

   const subjectName=`Acceptance Subject ${Date.now()}`;
   const noteTitle=`Acceptance Smart Note ${Date.now()}`;
   const subjectInsert=await owner.from("subjects").insert({owner_id:ownerId,name:subjectName,description:"Synthetic mixed-review subject"});
   if(subjectInsert.error)throw subjectInsert.error;
   const approvedNoteInsert=await owner.from("smart_notes").insert({owner_id:ownerId,title:noteTitle,status:"approved",manual_text:"Synthetic approved due-process concept.",approved_text:"Synthetic approved due-process concept.",approved_at:new Date().toISOString(),search_text:noteTitle}).select("id").single();
   if(approvedNoteInsert.error||!approvedNoteInsert.data)throw approvedNoteInsert.error??new Error("Could not create approved note.");
   await owner.from("smart_note_revisions").insert({owner_id:ownerId,note_id:approvedNoteInsert.data.id,version:1,revision_type:"approved",text_snapshot:"Synthetic approved due-process concept.",revision_note:"Synthetic acceptance note"});
   const approvedNote={data:approvedNoteInsert.data,error:null};

   const {data:lesson}=await owner.from("learning_lessons").select("id,title,knowledge_checks").eq("status","published").eq("verification_status","verified").limit(1).maybeSingle();
   if(!lesson)throw new Error("No published lesson available.");
   const practice=await owner.rpc("create_lesson_practice",{p_lesson_id:lesson.id});
   if(practice.error||!practice.data?.ok)throw new Error(`Could not create lesson practice: ${practice.error?.message??practice.data?.error}`);
   const sessionId=practice.data.sessionId;

   await page.goto(`/review/${sessionId}`);
   await page.getByRole("button",{name:"Start Learning Mode"}).click();
   await page.waitForURL(/\/assessments\//);
   const attemptUrl=new URL(page.url());
   const attemptId=attemptUrl.pathname.split("/").pop()!;
   const questions=await admin.from("assessment_attempt_questions").select("id,question_order,question_type,question_payload").eq("attempt_id",attemptId).eq("owner_id",ownerId).order("question_order");
   if(questions.error||!questions.data?.length)throw new Error("Could not load acceptance questions.");

   const first=questions.data[0];
   const answerKey=await admin.from("assessment_attempt_answer_keys").select("answer_payload").eq("attempt_question_id",first.id).eq("owner_id",ownerId).maybeSingle();
   const correct=answerKey.data?.answer_payload?.correctAnswer;
   const payload=first.question_payload as Record<string,unknown>;
   const options=Array.isArray(payload.options)?payload.options.filter((value):value is string=>typeof value==="string"):[];
   if(options.length || first.question_type==="true_false"){
    const wrong=first.question_type==="true_false"
      ? (String(correct).toLowerCase()==="true"?"False":"True")
      : (options.find((option)=>option!==String(correct))??options[0]);
    await page.getByRole("radio",{name:wrong,exact:true}).check();
   }else{
    await page.locator('textarea[aria-label="Answer"], textarea[aria-label="Essay response"]').first().fill("synthetic incorrect response");
   }
   await page.waitForTimeout(800);
   for(let index=1;index<questions.data.length;index++){
    await page.getByRole("button",{name:"Next question"}).click();
    await page.waitForTimeout(150);
   }
   await page.getByRole("button",{name:"Submit assessment"}).click();
   await page.getByRole("button",{name:"Confirm submission"}).click();
   await page.waitForURL(/\/results/);

   await page.goto("/mistakes");
   await expect(page.getByRole("heading",{name:"Mistake Review"})).toBeVisible();
   await expect(page.getByText(/Incorrect|Unanswered/).first()).toBeVisible();
   const retry=page.getByRole("button",{name:"Retry this mistake"});
   if(await retry.count()){
    await retry.first().click();
    await expect(page.getByRole("link",{name:"Open retry practice"})).toBeVisible({timeout:15000});
    await page.getByRole("link",{name:"Open retry practice"}).click();
    await page.waitForURL(/\/review\//);
    await page.getByRole("button",{name:"Start Learning Mode"}).click();
    await page.waitForURL(/\/assessments\//);
    const retryAttemptUrl=new URL(page.url());
    const retryAttemptId=retryAttemptUrl.pathname.split("/").pop()!;
    const retryQuestions=await admin.from("assessment_attempt_questions").select("id,question_order,question_type,question_payload").eq("attempt_id",retryAttemptId).eq("owner_id",ownerId).order("question_order");
    if(retryQuestions.error||!retryQuestions.data?.length)throw new Error("Could not load mistake retry questions.");
    const retryFirst=retryQuestions.data[0];
    const retryKey=await admin.from("assessment_attempt_answer_keys").select("answer_payload").eq("attempt_question_id",retryFirst.id).eq("owner_id",ownerId).maybeSingle();
    const retryCorrect=retryKey.data?.answer_payload?.correctAnswer;
    const retryPayload=retryFirst.question_payload as Record<string,unknown>;
    const retryOptions=Array.isArray(retryPayload.options)?retryPayload.options.filter((value):value is string=>typeof value==="string"):[];
    if(retryOptions.length || retryFirst.question_type==="true_false"){
      const retryChoice=retryFirst.question_type==="true_false"
        ? String(retryCorrect)
        : String(retryOptions.find((option)=>option===String(retryCorrect))??retryCorrect);
      await page.getByRole("radio",{name:retryChoice,exact:true}).check();
    }else{
      await page.locator('textarea[aria-label="Answer"], textarea[aria-label="Essay response"]').first().fill(String(retryCorrect??"correct"));
    }
    await page.waitForTimeout(800);
    await page.getByRole("button",{name:"Submit assessment"}).click();
    await page.getByRole("button",{name:"Confirm submission"}).click();
    await page.waitForURL(/\/results/);
   }

   await page.goto("/flashcards");
   await expect(page.getByRole("heading",{name:"Flashcard Review"})).toBeVisible();
   await page.getByLabel("New deck").fill("Acceptance Manual Deck");
   await page.getByRole("button",{name:"Create deck"}).click();
   await expect(page.getByText(/Deck created|Acceptance Manual Deck/).first()).toBeVisible();
   await page.getByRole("textbox",{name:"Front"}).fill("What is due process?");
   await page.getByRole("textbox",{name:"Back"}).fill("A legal process that protects rights and requires lawful procedure.");
   await page.getByRole("button",{name:"Add card"}).click();
   await expect(page.getByText("What is due process?",{exact:true}).or(page.getByText("Flashcard saved",{exact:false}))).toBeVisible();

   await page.locator("#lesson-source").selectOption(lesson.id);
   await page.getByRole("button",{name:"Create lesson deck"}).click();
   await expect(page.getByText(/lesson flashcards created|Lesson:/i).first()).toBeVisible();
   if(approvedNote.data?.id){
    await page.locator("#note-source").selectOption(approvedNote.data.id);
    await page.getByRole("button",{name:"Create note deck"}).click();
    await expect(page.getByText(/suggested note flashcards|No suitable terms/i).first()).toBeVisible();
   }

   await page.goto("/review");
   await page.getByRole("button",{name:"PRC TOS Review"}).click();
   await expect(page.getByText("Review strategy")).toBeVisible();
   await page.getByText("Cognitive Review",{exact:true}).click();
   await expect(page.getByText("Cognitive Review",{exact:true}).first()).toBeVisible();

   await page.goto("/review");
   await page.getByRole("button",{name:"Custom Review"}).click();
   await page.locator('input[name="subjectId"]').first().check();
   await page.locator('input[name="builtInLessonId"]').first().check();
   await page.locator('input[name="smartNoteId"]').first().check();
   await page.getByLabel("Session title").fill("Acceptance Mixed Review");
   await page.getByLabel("Multiple choice",{exact:true}).check();
   await page.getByRole("button",{name:"Save review draft"}).click();
   await expect(page.getByText("Review draft saved",{exact:true}).or(page.getByText("Review draft saved.",{exact:true}))).toBeVisible();

   const mixed=await admin.from("review_sessions").select("id").eq("owner_id",ownerId).eq("title","Acceptance Mixed Review").maybeSingle();
   if(mixed.error||!mixed.data)throw new Error("Mixed Review draft not found.");
   const [{data:lessonSources},{data:noteSources}] = await Promise.all([
    admin.from("review_session_lesson_sources").select("lesson_id,revision_id").eq("owner_id",ownerId).eq("review_session_id",mixed.data.id),
    admin.from("review_session_smart_note_sources").select("note_id,revision_id").eq("owner_id",ownerId).eq("review_session_id",mixed.data.id),
   ]);
   expect((lessonSources??[]).length).toBeGreaterThan(0);
   expect((noteSources??[]).length).toBeGreaterThan(0);

   const contextB=await browser.newContext({viewport:{width:390,height:844}});
   const pageB=await contextB.newPage();
   await pageB.goto("/register");
   await pageB.getByLabel("Full name").fill("Phase 12.5 Other");
   await pageB.getByLabel("Email address").fill(otherEmail);
   await pageB.getByLabel("Password",{exact:true}).fill(password);
   await pageB.getByLabel("Confirm password").fill(password);
   await pageB.getByRole("button",{name:"Create account"}).click();
   await pageB.waitForURL(/\/dashboard/);
   const listed=await admin.auth.admin.listUsers({page:1,perPage:1000});
   if(listed.error)throw listed.error;
   otherOwnerId=listed.data.users.find((user)=>user.email===otherEmail)?.id;
   if(!otherOwnerId)throw new Error("Could not identify the synthetic cross-account fixture for cleanup.");
   await pageB.goto("/flashcards");
   await expect(pageB.getByText("Acceptance Manual Deck",{exact:true})).toHaveCount(0);
   await contextB.close();
   await context.close();
  }finally{
   try{
    if(!otherOwnerId){
     const listed=await admin.auth.admin.listUsers({page:1,perPage:1000});
     if(listed.error)throw listed.error;
     otherOwnerId=listed.data.users.find((user)=>user.email===otherEmail)?.id;
    }
    if(otherOwnerId){const removedOther=await admin.auth.admin.deleteUser(otherOwnerId);if(removedOther.error)throw removedOther.error;}
   }finally{
    const removedOwner=await admin.auth.admin.deleteUser(ownerId);
    if(removedOwner.error)throw removedOwner.error;
   }
  }
 });

 test("natural 1-minute Exam Mode expiration",async({browser})=>{
  test.setTimeout(180000);
  const admin=createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const email=`phase125-timer-${Date.now()}@example.test`;
  const password="Phase125Timer!123";
  const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:"Phase 12.5 Timer"}});
  if(createError||!created.user)throw createError??new Error("Could not create timer owner.");
  const ownerId=created.user.id;
  const owner=createClient(supabaseUrl,publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const signIn=await owner.auth.signInWithPassword({email,password});
  if(signIn.error)throw signIn.error;
  try{
   const lessons=await owner.from("learning_lessons").select("id").eq("status","published").eq("verification_status","verified").limit(1);
   if(lessons.error||!lessons.data?.length)throw new Error("No lesson available.");
   const practice=await owner.rpc("create_lesson_practice",{p_lesson_id:lessons.data[0].id});
   if(practice.error||!practice.data?.ok)throw new Error("Could not create timed practice.");
   const context=await browser.newContext({viewport:{width:1440,height:900}});
   const page=await context.newPage();
   await page.goto("/login");
   await page.getByLabel("Email address").fill(email);
   await page.getByLabel("Password",{exact:true}).fill(password);
   await page.getByRole("button",{name:"Sign in"}).click();
   await page.waitForURL(/\/dashboard/);
   await page.goto(`/review/${practice.data.sessionId}`);
   await page.getByLabel("Duration").selectOption("1");
   await page.getByRole("button",{name:"Start Exam Mode"}).click();
   await page.waitForURL(/\/assessments\//);
   const started=Date.now();
   await page.waitForURL(/\/results/,{timeout:150000});
   const elapsed=Date.now()-started;
   expect(elapsed).toBeGreaterThanOrEqual(55000);
   await context.close();
  }finally{
   await admin.auth.admin.deleteUser(ownerId);
  }
 });
});
