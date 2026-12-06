import {test,expect} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
test.skip(process.env.PHASE127_LOCAL_TEST!=="true","Explicit synthetic instance-A acceptance only");
test("mock examinations: allocation, player, expiry, ratings, provenance and isolation",async({page})=>{
 const opts={auth:{persistSession:false,autoRefreshToken:false}};
 const admin=createClient("http://127.0.0.1:56001",process.env.SUPABASE_SERVICE_ROLE_KEY!,opts);
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
 const owner=createClient("http://127.0.0.1:56001",key,opts),other=createClient("http://127.0.0.1:56001",key,opts);
 const suffix=Date.now()+"-"+Math.random().toString(36).slice(2),email=`mock-${suffix}@example.test`,pass=`Synthetic-${suffix}-A1!`,ids:string[]=[];
 try {
 for(const address of [email,`other-${suffix}@example.test`]) {const r=await admin.auth.admin.createUser({email:address,password:pass,email_confirm:true});expect(r.error).toBeNull();ids.push(r.data.user!.id);}
 expect((await owner.auth.signInWithPassword({email,password:pass})).error).toBeNull();expect((await other.auth.signInWithPassword({email:`other-${suffix}@example.test`,password:pass})).error).toBeNull();
 const bank=await admin.from("mock_exam_question_bank").select("id,subject_id,fingerprint");expect(bank.error).toBeNull();expect(bank.data).toHaveLength(31);expect(new Set(bank.data!.map(q=>q.fingerprint)).size).toBe(31);
 for(const n of [60,120,180]){const r=await admin.rpc("create_mock_examination",{p_owner:ids[0],p_count:n,p_minutes:30});expect(r.error).toBeNull();expect(r.data.error).toBe("insufficient_questions");}
 expect((await owner.rpc("create_mock_examination",{p_owner:ids[0],p_count:21,p_minutes:30})).error).not.toBeNull();
 await page.goto("/login");await page.getByLabel("Email address").fill(email);await page.getByLabel("Password",{exact:true}).fill(pass);await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL(/dashboard/);
 await page.goto("/mock-exams");await expect(page.getByRole("heading",{name:"Comprehensive Mock Board Examination",exact:true})).toBeVisible();await expect(page.getByLabel("Custom question count")).toHaveValue("21");await expect(page.getByRole("button",{name:/Quick Mock/})).toBeDisabled();
 await page.getByRole("button",{name:"Start mock examination"}).click();await page.waitForURL(/assessments\/[a-f0-9-]+$/);const attemptId=page.url().split("/").pop()!;
 const exam=await owner.from("mock_examinations").select("*").eq("attempt_id",attemptId).single();expect(exam.error).toBeNull();expect(exam.data!.configuration.allocation.map((r:{count:number})=>r.count)).toEqual([5,4,4,3,3,2]);
 const questions=await admin.from("assessment_attempt_questions").select("*").eq("attempt_id",attemptId).order("question_order");expect(questions.error).toBeNull();expect(questions.data).toHaveLength(21);
 expect(new Set(questions.data!.map(q=>q.question_payload.contentFingerprint)).size).toBe(21);for(const q of questions.data!){expect(q.question_payload.sourceLessonIds).toHaveLength(1);expect(q.question_payload.revisionIds).toHaveLength(1);expect(q.blueprint_id).toBeTruthy();expect(q.competency_id).toBeTruthy();expect(q.bloom_level_id).toBeTruthy();expect(q.question_payload.correctAnswer).toBeUndefined();expect(q.question_payload.explanation).toBeUndefined();expect(q.question_payload.referenceIds.length).toBeGreaterThan(0);expect(q.question_payload.competencyMappings.length).toBeGreaterThan(0);expect(q.bloom_source_snapshot.knowledgeCheckMappingId).toBe(q.question_payload.checkMappingId);}
 expect((await other.from("mock_examinations").select("*").eq("attempt_id",attemptId)).data).toEqual([]);expect((await other.from("assessment_attempt_questions").select("id").eq("attempt_id",attemptId)).data).toEqual([]);
 expect((await owner.from("mock_exam_question_bank").select("*")).error).not.toBeNull();expect((await owner.from("assessment_attempt_answer_keys").select("*").eq("attempt_id",attemptId)).error).not.toBeNull();
 expect((await admin.from("mock_examinations").update({configuration:{}}).eq("attempt_id",attemptId)).error).not.toBeNull();
 const keys=await admin.from("assessment_attempt_answer_keys").select("attempt_question_id,answer_payload").eq("attempt_id",attemptId);expect(keys.error).toBeNull();
 await page.getByLabel("Flag for later review").check();await page.getByRole("button",{name:"Save response",exact:true}).click();await expect(page.getByRole("status")).toContainText("Response saved");await page.reload();await expect(page.getByLabel("Flag for later review")).toBeChecked();
 await page.getByLabel("Subject sections").getByRole("button",{name:"Forensic Science",exact:true}).click();await page.getByRole("button",{name:/^Question 1, /}).click();await page.getByRole("button",{name:"Next question"}).click();await expect(page.getByText("Question 2 of 21",{exact:true})).toBeVisible();await page.getByRole("button",{name:"Previous",exact:true}).click();
 // Use the UI for one answer, then trusted RPCs for known deterministic correctness coverage.
 const radios=page.getByRole("radio"),checks=page.getByRole("checkbox");if(await radios.count())await radios.first().check();else if(await page.getByRole("textbox").count())await page.getByRole("textbox").first().fill("Synthetic response");else await checks.first().check();
 await page.getByRole("button",{name:"Save response",exact:true}).click();await expect(page.getByRole("status")).toContainText("Response saved");await page.reload();
 const persisted=await owner.from("assessment_responses").select("response_payload").eq("attempt_question_id",questions.data![0].id).single();expect(persisted.error).toBeNull();expect(persisted.data!.response_payload).not.toBeNull();
 for(let i=0;i<questions.data!.length;i++){const q=questions.data![i];const answer=keys.data!.find(k=>k.attempt_question_id===q.id)!.answer_payload;const response=i===0?answer.correctAnswers??answer.correctAnswer:i===1?"Deliberately incorrect synthetic response":null;const saved=await admin.rpc("save_assessment_response",{p_owner_id:ids[0],p_attempt_id:attemptId,p_attempt_question_id:q.id,p_response_payload:response,p_is_flagged:i===0});expect(saved.data.ok).toBe(true);}
 await page.reload();await page.getByRole("button",{name:"Submit examination",exact:true}).click();await expect(page.getByRole("dialog")).toContainText("19 unanswered");await page.getByRole("button",{name:"Confirm submission"}).click();await page.waitForURL(/results$/);
 await expect(page.getByRole("heading",{name:"Mock examination analysis"})).toBeVisible();await expect(page.getByText(/Simulated weighted rating:/)).toBeVisible();
 const summary=await owner.from("assessment_summaries").select("*").eq("attempt_id",attemptId).single();expect(summary.data.objective_correct_count).toBe(1);expect(summary.data.objective_incorrect_count).toBe(1);expect(summary.data.objective_unanswered_count).toBe(19);
 const rating=await owner.from("assessment_rating_snapshots").select("*").eq("attempt_id",attemptId).single();expect(rating.data.complete).toBe(true);expect(Number(rating.data.overall_rating)).toBeCloseTo(4,6);
 const concurrent=await Promise.all([1,2].map(()=>admin.rpc("submit_assessment_attempt",{p_owner_id:ids[0],p_attempt_id:attemptId,p_force_expired:false})));expect(concurrent.every(r=>r.data.ok)).toBe(true);
 const denied=await admin.rpc("save_assessment_response",{p_owner_id:ids[0],p_attempt_id:attemptId,p_attempt_question_id:questions.data![0].id,p_response_payload:"late",p_is_flagged:false});expect(denied.data.ok).toBe(false);
 await page.getByRole("link",{name:"Review relevant lesson"}).first().click();await expect(page).toHaveURL(/library\//);
 // Subject-only exam expires naturally, without modifying its stored deadline.
 await page.goto("/mock-exams");const subjects=await owner.from("exam_blueprint_subjects").select("id").order("sort_order");await page.getByLabel("Examination scope").selectOption(subjects.data![1].id);await page.getByLabel("Duration in minutes").fill("1");await page.getByRole("button",{name:"Start mock examination"}).click();await page.waitForURL(/assessments\/[a-f0-9-]+$/);const expiringId=page.url().split("/").pop()!;await page.waitForURL(/results$/,{timeout:85000});
 const expired=await owner.from("assessment_attempts").select("status").eq("id",expiringId).single();expect(expired.data!.status).toBe("expired");const incomplete=await owner.from("assessment_rating_snapshots").select("complete,overall_rating").eq("attempt_id",expiringId).single();expect(incomplete.data!.complete).toBe(false);expect(incomplete.data!.overall_rating).toBeNull();
 const expiredQuestion=await owner.from("assessment_attempt_questions").select("id").eq("attempt_id",expiringId).limit(1).single();
 const postDeadline=await admin.rpc("save_assessment_response",{p_owner_id:ids[0],p_attempt_id:expiringId,p_attempt_question_id:expiredQuestion.data!.id,p_response_payload:"late response",p_is_flagged:false});expect(postDeadline.data.ok).toBe(false);
 const unchanged=await owner.from("assessment_responses").select("response_payload").eq("attempt_id",expiringId);expect((unchanged.data??[]).every(r=>r.response_payload===null)).toBe(true);
 await page.goto("/mock-exams");await expect(page.getByText("No comparable complete rating evidence").first()).toBeVisible();
 } finally {await owner.auth.signOut();await other.auth.signOut();for(const id of ids){const r=await admin.auth.admin.deleteUser(id);if(r.error)throw r.error;}}
});


test("comparable history, reconnect and simultaneous first finalization",async({page})=>{
 page.setDefaultTimeout(15000);
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const admin=createClient("http://127.0.0.1:56001",process.env.SUPABASE_SERVICE_ROLE_KEY!,options);
 const owner=createClient("http://127.0.0.1:56001",process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,options);
 const suffix=Date.now()+"-"+Math.random().toString(36).slice(2),email=`mock-history-${suffix}@example.test`,password=`Synthetic-${suffix}-A1!`;
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});expect(created.error).toBeNull();const id=created.data.user!.id;
 try {
 expect((await owner.auth.signInWithPassword({email,password})).error).toBeNull();
 await page.goto("/login");await page.getByLabel("Email address").fill(email);await page.getByLabel("Password",{exact:true}).fill(password);await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL(/dashboard/);
 for(let n=0;n<2;n++) {
 await page.goto("/mock-exams");await page.getByRole("button",{name:"Start mock examination"}).click();await page.waitForURL(/assessments\/[a-f0-9-]+$/);const attemptId=page.url().split("/").pop()!;
 const q=await owner.from("assessment_attempt_questions").select("id").eq("attempt_id",attemptId).order("question_order").limit(1).single();expect(q.error).toBeNull();
 if(n===0){await expect(page.getByRole("radio").first()).toBeVisible();await page.context().setOffline(true);await page.getByRole("radio").first().check();await expect(page.getByRole("alert").filter({hasText:"Response not saved"})).toContainText("not saved",{timeout:15000});await page.getByRole("button",{name:"Next question",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"Response not saved"})).toBeVisible();await page.context().setOffline(false);await page.getByRole("button",{name:"Save response",exact:true}).click();await expect(page.getByRole("status")).toContainText("Response saved");await page.getByRole("button",{name:"Submit examination",exact:true}).click();await page.getByRole("button",{name:"Confirm submission"}).click();await expect(page.getByRole("alert").filter({hasText:"Some responses are not saved"})).toBeVisible();await page.getByRole("button",{name:/^Question 1, /}).click();await page.getByRole("button",{name:"Save response",exact:true}).click();await expect(page.getByRole("status")).toContainText("Response saved");await page.reload();await expect(page.getByRole("radio").first()).toBeChecked();}
 // Both requests race while the attempt is in progress; exactly one result set must survive.
 const result=await Promise.all([1,2].map(()=>admin.rpc("submit_assessment_attempt",{p_owner_id:id,p_attempt_id:attemptId,p_force_expired:false})));
 expect(result.every(r=>!r.error&&r.data.ok)).toBe(true);
 const counts=await owner.from("assessment_objective_scores").select("attempt_question_id").eq("attempt_id",attemptId);expect(counts.data).toHaveLength(21);
 // The ordinary Server Action also materializes the idempotent rating snapshot.
 await page.getByRole("button",{name:"Submit examination",exact:true}).click();await page.getByRole("button",{name:"Confirm submission"}).click();await page.waitForURL(/results$/);await expect(page.getByText(/Simulated weighted rating:/)).toBeVisible();
 const before=await owner.from("assessment_rating_snapshots").select("*").eq("attempt_id",attemptId);expect(before.data).toHaveLength(1);
 const write=await admin.from("assessment_rating_snapshots").update({overall_rating:99}).eq("attempt_id",attemptId);expect(write.error).not.toBeNull();
 const after=await owner.from("assessment_rating_snapshots").select("*").eq("attempt_id",attemptId);expect(after.data).toEqual(before.data);
 }
 await page.goto("/mock-exams");await expect(page.getByText(/Change from comparable exam:/)).toBeVisible();await expect(page.getByRole("heading",{name:"Recurring mistake observations"})).toBeVisible();
 } finally {await page.context().setOffline(false).catch(()=>{});await owner.auth.signOut();const cleanup=await admin.auth.admin.deleteUser(id);if(cleanup.error)throw cleanup.error;}
});
