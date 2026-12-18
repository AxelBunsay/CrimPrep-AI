import {test,expect} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
import {validateQualityQuestion} from "../../src/lib/question-quality/validation";
test.skip(process.env.PHASE128_LOCAL_TEST!=="true","Explicit local synthetic reviewer acceptance only");
test("review workflow, publication isolation, concurrency and preserved exam revisions",async({page,browser})=>{
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const admin=createClient("http://127.0.0.1:56001",process.env.SUPABASE_SERVICE_ROLE_KEY!,options);
 const reviewer=createClient("http://127.0.0.1:56001",process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,options);
 const ordinary=createClient("http://127.0.0.1:56001",process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,options);
 const tag=Date.now()+"-"+Math.random().toString(36).slice(2),email=`qa-${tag}@example.test`,otherEmail=`qa-other-${tag}@example.test`,password=`Synthetic-${tag}-A1!`,ids:string[]=[];
 const checklist=Object.fromEntries(["factualAccuracy","answerDefensibility","sourceCurrency","subjectAlignment","competencyAlignment","cognitiveClassification","difficultyBasis","duplicatePurpose","originality","academicSafety"].map(k=>[k,true]));
 const note="Synthetic workflow test only; this attestation is not genuine academic verification.";
 try {
  for(const address of [email,otherEmail]){const r=await admin.auth.admin.createUser({email:address,password,email_confirm:true});expect(r.error).toBeNull();ids.push(r.data.user!.id);}
  expect((await admin.from("question_quality_reviewers").insert({user_id:ids[0],scope:"synthetic"})).error).toBeNull();
  expect((await reviewer.auth.signInWithPassword({email,password})).error).toBeNull();expect((await ordinary.auth.signInWithPassword({email:otherEmail,password})).error).toBeNull();
  expect((await ordinary.auth.updateUser({data:{role:"academic",is_admin:true}})).error).toBeNull();
  expect((await ordinary.from("question_quality_reviewers").insert({user_id:ids[1],scope:"academic"})).error).not.toBeNull();
  expect((await ordinary.from("question_quality_reviewers").select("*")).data).toEqual([]);
  expect((await ordinary.from("question_quality_versions").select("id,question")).data).toEqual([]);
  const {data:subjects}=await admin.from("exam_blueprint_subjects").select("id,subject_code").order("sort_order");
  const candidates=[];
  for(const [index,subject] of subjects!.entries()){
   const base=await admin.from("question_quality_versions").select("lesson_id,revision_id,question").eq("origin","legacy").eq("question->>subjectId",subject.id).eq("state","requires_academic_review").limit(1).single();expect(base.error).toBeNull();
   const question={...base.data!.question,type:"multiple_choice",prompt:`Synthetic ${tag} section ${index+1}: which fixture label is designated for this software test?`,options:[`Label ${index+1}`,"Other label"],answer:`Label ${index+1}`,explanation:"This is an isolated software fixture. The designated label tests scoring and is not an academic examination claim.",difficulty:"unclassified",difficultyBasis:"unclassified"};
   const made=await admin.from("question_quality_versions").insert({origin:"synthetic",test_owner:ids[0],author_id:ids[1],lesson_id:base.data!.lesson_id,revision_id:base.data!.revision_id,question}).select("*").single();expect(made.error).toBeNull();candidates.push(made.data!);
  }
  const first=candidates[0];
  expect((await ordinary.from("question_quality_versions").update({state:"published"}).eq("id",first.id)).error).not.toBeNull();
  expect((await ordinary.rpc("transition_question_quality",{p_id:first.id,p_expected:0,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).error).not.toBeNull();
  expect((await admin.from("mock_exam_question_bank").select("id").eq("test_owner",ids[0])).data).toEqual([]);
  const invalid=await admin.from("question_quality_versions").insert({origin:"synthetic",test_owner:ids[0],author_id:ids[1],lesson_id:first.lesson_id,revision_id:first.revision_id,question:{...first.question,prompt:`Malformed fixture ${tag}: which absent option should fail validation?`,answer:"Missing option",sources:[]}}).select("*").single();expect(invalid.error).toBeNull();
  const bad=await admin.rpc("transition_question_quality",{p_id:invalid.data!.id,p_expected:0,p_action:"validate",p_report:validateQualityQuestion(invalid.data!.question)});expect(bad.error).toBeNull();expect(bad.data.state).toBe("validation_failed");
  expect((await admin.rpc("transition_question_quality",{p_id:invalid.data!.id,p_expected:2,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).error).not.toBeNull();
  await page.goto("/login");await page.getByLabel("Email address").fill(email);await page.getByLabel("Password",{exact:true}).fill(password);await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL(/dashboard/);
  await page.goto(`/question-quality/${first.id}`);await expect(page.getByRole("heading",{name:"Academic question review"})).toBeVisible();await page.getByRole("button",{name:"Run structural validation"}).click();await expect(page.getByText("requires academic review",{exact:true})).toBeVisible();
  await page.getByLabel("Review evidence and source-specific reasoning").fill(note);for(const c of await page.getByRole("checkbox").all())await c.check();await page.getByRole("button",{name:"Record academic approval"}).click();await expect(page.getByText("approved",{exact:true})).toBeVisible();
  expect((await admin.from("mock_exam_question_bank").select("id").eq("test_owner",ids[0])).data).toEqual([]);
  await page.getByLabel("Review evidence and source-specific reasoning").fill(note);await page.getByRole("button",{name:"Publish approved version"}).click();await expect(page.getByText("published",{exact:true})).toBeVisible();
  for(const q of candidates.slice(1)){
   expect((await admin.rpc("transition_question_quality",{p_id:q.id,p_expected:0,p_action:"validate",p_actor:ids[0],p_report:validateQualityQuestion(q.question)})).data.ok).toBe(true);
   expect((await admin.rpc("transition_question_quality",{p_id:q.id,p_expected:2,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).data.ok).toBe(true);
   const race=await Promise.all([1,2].map(()=>admin.rpc("transition_question_quality",{p_id:q.id,p_expected:3,p_action:"publish",p_actor:ids[0],p_note:note})));
   expect(race.filter(r=>r.data?.ok)).toHaveLength(1);expect(race.filter(r=>r.data?.error==="stale_review")).toHaveLength(1);
  }
  // An exact identity cannot be published twice even if a caller bypasses advisory warnings.
  const duplicate=await admin.from("question_quality_versions").insert({origin:"synthetic",test_owner:ids[0],author_id:ids[1],lesson_id:first.lesson_id,revision_id:first.revision_id,question:first.question}).select("id").single();expect(duplicate.error).toBeNull();
  expect((await admin.rpc("transition_question_quality",{p_id:duplicate.data!.id,p_expected:0,p_action:"validate",p_actor:ids[0],p_report:validateQualityQuestion(first.question)})).data.ok).toBe(true);
  expect((await admin.rpc("transition_question_quality",{p_id:duplicate.data!.id,p_expected:2,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).data.ok).toBe(true);
  expect((await admin.rpc("transition_question_quality",{p_id:duplicate.data!.id,p_expected:3,p_action:"publish",p_actor:ids[0],p_note:note})).error).not.toBeNull();
  // Two different revisions race for the same Unicode-normalized publication identity.
  const raceBase={...first.question,prompt:`Concurrent publication identity ${tag}: select the designated test label.`};
  const wide=(s:string)=>s.replace(/[A-Za-z0-9]/g,c=>String.fromCharCode(c.charCodeAt(0)+0xfee0));
  const raceIds:string[]=[];
  for(const question of [raceBase,{...raceBase,prompt:wide(raceBase.prompt),options:raceBase.options.map(wide),answer:wide(raceBase.answer)}]){
   const q=await admin.from("question_quality_versions").insert({origin:"synthetic",test_owner:ids[0],author_id:ids[1],lesson_id:first.lesson_id,revision_id:first.revision_id,question}).select("id").single();expect(q.error).toBeNull();raceIds.push(q.data!.id);
   expect((await admin.rpc("transition_question_quality",{p_id:q.data!.id,p_expected:0,p_action:"validate",p_actor:ids[0],p_report:validateQualityQuestion(question)})).error).toBeNull();
   expect((await admin.rpc("transition_question_quality",{p_id:q.data!.id,p_expected:2,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).error).toBeNull();
  }
  const publications=await Promise.all(raceIds.map(id=>admin.rpc("transition_question_quality",{p_id:id,p_expected:3,p_action:"publish",p_actor:ids[0],p_note:note})));
  expect(publications.filter(r=>r.data?.ok)).toHaveLength(1);expect(publications.filter(r=>r.error?.code==="23505")).toHaveLength(1);
  expect((await admin.rpc("transition_question_quality",{p_id:raceIds[publications.findIndex(r=>r.data?.ok)],p_expected:4,p_action:"retire",p_actor:ids[0],p_note:note})).error).toBeNull();
  const shared=await admin.from("question_quality_versions").select("id,state_version").eq("origin","legacy").eq("state","requires_academic_review").limit(1).single();
  expect((await admin.rpc("transition_question_quality",{p_id:shared.data!.id,p_expected:shared.data!.state_version,p_action:"approve",p_actor:ids[0],p_note:note,p_checklist:checklist})).error).not.toBeNull();
  expect((await admin.rpc("transition_question_quality",{p_id:shared.data!.id,p_expected:shared.data!.state_version,p_action:"validate",p_actor:ids[0],p_report:validateQualityQuestion(first.question)})).error).not.toBeNull();
  expect((await admin.rpc("create_mock_examination",{p_owner:ids[1],p_count:6,p_minutes:30})).data.error).toBe("insufficient_questions");
  await page.goto("/mock-exams");await expect(page.getByLabel("Custom question count")).toHaveValue("6");for(const preset of [/Quick Mock/,/Standard Mock/,/Extended Mock/])await expect(page.getByRole("button",{name:preset})).toBeDisabled();await page.getByRole("button",{name:"Start mock examination"}).click();await page.waitForURL(/assessments\/[a-f0-9-]+$/);const attemptId=page.url().split("/").pop()!;
  const snapshot=await reviewer.from("assessment_attempt_questions").select("id,question_payload").eq("attempt_id",attemptId);expect(snapshot.data).toHaveLength(6);expect(new Set(snapshot.data!.map(q=>q.question_payload.contentFingerprint)).size).toBe(6);expect(snapshot.data!.every(q=>q.question_payload.qaQuestionId&&q.question_payload.qaSources?.length&&!q.question_payload.answer)).toBe(true);
  expect((await reviewer.from("assessment_attempt_answer_keys").select("*").eq("attempt_id",attemptId)).error).not.toBeNull();expect((await ordinary.from("assessment_attempt_questions").select("id").eq("attempt_id",attemptId)).data).toEqual([]);
  await page.getByRole("radio").first().check();await page.getByRole("button",{name:"Save response",exact:true}).click();await expect(page.getByText("Response saved.", { exact: true })).toBeVisible();
  await page.getByRole("button",{name:"Submit examination",exact:true}).click();await page.getByRole("button",{name:"Confirm submission"}).click();await page.waitForURL(/results$/);await expect(page.getByRole("heading",{name:"Mock examination analysis"})).toBeVisible();
  // Retire a published version and create a new immutable revision; old attempt bodies remain identical.
  await page.goto(`/question-quality/${first.id}`);await page.getByLabel("Review evidence and source-specific reasoning").fill(note);await page.getByRole("button",{name:"Retire version"}).click();await expect(page.getByText("retired",{exact:true})).toBeVisible();
  await expect(page.getByText(/1 correct of 1 learners/)).toBeVisible();
  await page.reload();await page.locator("summary").click();await expect(page.locator("details")).toHaveAttribute("open","");await page.getByRole("textbox",{name:"Question stem",exact:true}).fill(first.question.prompt+" Revised wording for review.");await page.getByRole("button",{name:"Save new draft revision"}).click();await expect(page.getByText("draft",{exact:true})).toBeVisible();
  const unchanged=await reviewer.from("assessment_attempt_questions").select("id,question_payload").eq("attempt_id",attemptId);expect(unchanged.data).toEqual(snapshot.data);
  expect((await admin.from("question_quality_versions").update({question:{...first.question,prompt:"Tampered"}}).eq("id",first.id)).error).not.toBeNull();
  const history=await reviewer.from("question_quality_history").select("to_state").eq("question_id",first.id).order("state_version");expect(history.data!.map(h=>h.to_state)).toEqual(["draft","validation_pending","requires_academic_review","approved","published","retired"]);
  await page.getByRole("link",{name:"Question review queue"}).click();await expect(page.getByRole("heading",{name:"Question Quality Review",exact:true})).toBeVisible();
  const otherContext=await browser.newContext();const otherPage=await otherContext.newPage();
  try {
   await otherPage.goto("http://127.0.0.1:3000/login");await otherPage.getByLabel("Email address").fill(otherEmail);await otherPage.getByLabel("Password",{exact:true}).fill(password);await otherPage.getByRole("button",{name:"Sign in",exact:true}).click();await otherPage.waitForURL(/dashboard/);
   await otherPage.goto(`http://127.0.0.1:3000/question-quality/${first.id}`);await expect(otherPage.getByText("Academic reviewer access required.",{exact:true})).toBeVisible();expect((await otherPage.request.get("http://127.0.0.1:3000/api/question-quality/audit")).status()).toBe(403);
   await otherPage.goto("http://127.0.0.1:3000/mock-exams");await expect(otherPage.getByText(/Largest supported configuration: 0 questions/)).toBeVisible();await expect(otherPage.getByRole("button",{name:"Start mock examination"})).toBeDisabled();
  } finally {await otherContext.close();}
 } finally {
  await reviewer.auth.signOut();await ordinary.auth.signOut();
  // Children have parent links: remove only this fixture scope, newest revisions first.
  if(ids[0]){const rows=await admin.from("question_quality_versions").select("id").eq("test_owner",ids[0]).order("version",{ascending:false});for(const row of rows.data??[]){const r=await admin.from("question_quality_versions").delete().eq("id",row.id).eq("test_owner",ids[0]);if(r.error)throw r.error;}}
  for(const id of ids){const r=await admin.auth.admin.deleteUser(id);if(r.error)throw r.error;}
 }
});
