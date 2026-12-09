import { createClient } from "@supabase/supabase-js";
import { test, expect } from "@playwright/test";

test.skip(process.env.PHASE126_LOCAL_TEST !== "true", "Requires the explicitly configured instance-A synthetic acceptance environment.");

const url = "http://127.0.0.1:56001";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

test("local simulator, saved history, and cross-account access", async ({ page }) => {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const owner = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const other = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const pass = `Synthetic-${suffix}-A1!`;
  const email = `rating-${suffix}@example.test`;
  const otherEmail = `rating-other-${suffix}@example.test`;
  const ids: string[] = [];
  try {
    for (const address of [email, otherEmail]) {
      const created = await admin.auth.admin.createUser({ email: address, password: pass, email_confirm: true, user_metadata: { full_name: "Rating Test" } });
      if (created.error || !created.data.user) throw created.error ?? new Error("Synthetic user creation failed");
      ids.push(created.data.user.id);
    }
    expect((await owner.auth.signInWithPassword({ email, password: pass })).error).toBeNull();
    expect((await other.auth.signInWithPassword({ email: otherEmail, password: pass })).error).toBeNull();
    const before = await owner.from("assessment_objective_scores").select("attempt_question_id", { count: "exact", head: true });
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(pass);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);
    await page.goto("/rating");
    await expect(page.getByRole("heading", { name: "Weighted Examination Rating Simulator" })).toBeVisible();
    await page.getByRole("button", { name: "Calculate weighted rating" }).click();
    await expect(page.getByText("75.00%", { exact: true }).first()).toBeVisible();
    const fields = page.locator('input[type="number"]');
    await fields.first().fill("101");
    await page.getByRole("button", { name: "Calculate weighted rating" }).click();
    await expect(page.getByText("Enter a whole number from 0 to 100 for each subject.")).toBeVisible();
    await page.getByRole("button", { name: "Reset scores" }).click();
    await expect(fields.first()).toHaveValue("75");
    await page.reload();
    await expect(page.getByText("Saved hypothetical simulations")).toBeVisible();
    await page.getByRole("button", { name: /^Load / }).first().click();
    await expect(page.getByText("Saved scores loaded.", { exact: false })).toBeVisible();
    const own = await owner.from("manual_rating_simulations").select("id");
    expect(own.error).toBeNull();
    expect(own.data?.length).toBeGreaterThan(0);
    const foreign = await other.from("manual_rating_simulations").select("id").eq("owner_id", ids[0]);
    expect(foreign.error).toBeNull();
    expect(foreign.data).toHaveLength(0);
    const protectedKeys = await other.from("assessment_attempt_answer_keys").select("attempt_question_id").limit(1);
    expect(protectedKeys.error).not.toBeNull();
    const snapshotWrite = await other.from("assessment_rating_snapshots").insert({owner_id: ids[0]});
    expect(snapshotWrite.error).not.toBeNull();
    const after = await owner.from("assessment_objective_scores").select("attempt_question_id", { count: "exact", head: true });
    expect(after.count).toBe(before.count);
    await page.goto("/analytics");
    await expect(page.getByRole("heading", { name: "Assessment practice rating history" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Bloom cognitive-level performance" })).toBeVisible();
    for (const [path, heading] of [["/library", "Books and materials"], ["/review", "Create a review session"], ["/tos", "PRC Table of Specifications"], ["/flashcards", "Flashcard Review"], ["/mistakes", "Mistake Review"]]) {
      await page.goto(path);
      await expect(page.getByRole("heading", {name: heading, exact:true})).toBeVisible();
    }
  } finally {
    for (const id of ids) {
      const result = await admin.auth.admin.deleteUser(id);
      if (result.error) throw result.error;
    }
  }
});

test("finalized lesson assessment creates an incomplete immutable practice snapshot", async ({ page }) => {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const owner = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `rating-assessment-${suffix}@example.test`;
  const password = `Synthetic-${suffix}-A1!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Rating Assessment Test" } });
  if (created.error || !created.data.user) throw created.error ?? new Error("Synthetic owner creation failed");
  const id = created.data.user.id;
  let otherId: string | undefined;
  try {
    expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
    const lesson = await owner.from("learning_lessons").select("id").eq("status", "published").eq("verification_status", "verified").limit(1).single();
    if (lesson.error || !lesson.data) throw lesson.error ?? new Error("Lesson unavailable");
    const practice = await owner.rpc("create_lesson_practice", { p_lesson_id: lesson.data.id });
    if (practice.error || !practice.data?.ok) throw practice.error ?? new Error("Practice creation failed");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);
    await page.goto(`/review/${practice.data.sessionId}`);
    await page.getByRole("button", { name: "Start Learning Mode" }).click();
    await Promise.race([page.waitForURL(/\/assessments\//), page.getByRole("link", { name: "Learning Mode Resume" }).waitFor()]);
    if (!page.url().includes("/assessments/")) await page.getByRole("link", { name: "Learning Mode Resume" }).click();
    await page.waitForURL(/\/assessments\//);
    const attemptId = new URL(page.url()).pathname.split("/").pop();
    await page.getByRole("heading", { name: "Questions", exact: true }).waitFor();
    await page.getByRole("button", { name: /Question \d+, unanswered/ }).last().click();
    await page.getByRole("button", { name: "Submit assessment" }).click();
    await page.getByRole("button", { name: "Confirm submission" }).click();
    await page.waitForURL(/\/results/);
    const saved = await owner.from("assessment_rating_snapshots").select("id,status,complete,overall_rating,subject_evidence").eq("attempt_id", attemptId).single();
    expect(saved.error).toBeNull();
    expect(saved.data?.complete).toBe(false);
    expect(saved.data?.overall_rating).toBeNull();
    expect(saved.data?.status).toBe("incomplete_subject_coverage");
    const second = await admin.auth.admin.createUser({ email: `rating-observer-${suffix}@example.test`, password, email_confirm: true });
    if (second.error || !second.data.user) throw second.error ?? new Error("Observer creation failed");
    otherId = second.data.user.id;
    const observer = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await observer.auth.signInWithPassword({ email: `rating-observer-${suffix}@example.test`, password })).error).toBeNull();
    const inaccessible = await observer.from("assessment_rating_snapshots").select("id").eq("id", saved.data!.id);
    expect(inaccessible.error).toBeNull();
    expect(inaccessible.data).toHaveLength(0);
    const denied = await observer.from("assessment_rating_snapshots").update({ status: "changed" }).eq("id", saved.data!.id);
    expect(denied.error).not.toBeNull();
    const serviceUpdate = await admin.from("assessment_rating_snapshots").update({ status: "changed" }).eq("id", saved.data!.id);
    expect(serviceUpdate.error).not.toBeNull();
    const scores = await owner.from("assessment_objective_scores").select("answered,is_correct").eq("attempt_id", attemptId);
    expect(scores.error).toBeNull();
    expect(scores.data?.length).toBeGreaterThan(0);
    expect(scores.data?.every((score) => !score.answered && score.is_correct === null)).toBe(true);
    await page.goto("/analytics");
    await expect(page.getByText("Incomplete subject coverage").first()).toBeVisible();
  } finally {
    if (otherId) { const deletedOther = await admin.auth.admin.deleteUser(otherId); if (deletedOther.error) throw deletedOther.error; }
    const deleted = await admin.auth.admin.deleteUser(id);
    if (deleted.error) throw deleted.error;
  }
});
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

function localSql(sql: string): string {
  if (process.env.PHASE126_LOCAL_TEST !== "true" || process.env.NEXT_PUBLIC_SUPABASE_URL !== url || process.env.AI_ENABLED !== "false") throw new Error("Local-only test gate failed");
  return execFileSync("docker", ["exec", "-i", "supabase_db_crimprep-p11-20880fed9979", "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"], { input: sql, encoding: "utf8", windowsHide: true }).trim();
}
function uuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error("Invalid fixture identifier");
  return value;
}

test("six-subject assessment records correct, incorrect, unanswered and pending essay evidence", async ({page}) => {
  test.setTimeout(120000);
  const admin = createClient(url, serviceKey, {auth:{persistSession:false,autoRefreshToken:false}});
  const owner = createClient(url, publicKey, {auth:{persistSession:false,autoRefreshToken:false}});
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `rating-six-${suffix}@example.test`;
  const password = `Synthetic-${suffix}-A1!`;
  const created = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:"Six Subject Test"}});
  if (created.error || !created.data.user) throw created.error ?? new Error("Synthetic owner creation failed");
  const id = uuid(created.data.user.id);
  try {
    expect((await owner.auth.signInWithPassword({email,password})).error).toBeNull();
    const lessonIds = localSql(`select distinct on (s.subject_code) l.id from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id where l.status='published' and l.verification_status='verified' order by s.subject_code,l.id;`).split(/\r?\n/).map(uuid);
    expect(lessonIds).toHaveLength(6);
    const sessions: string[] = [];
    for (const lessonId of lessonIds) {
      const practice = await owner.rpc("create_lesson_practice", {p_lesson_id:lessonId});
      if (practice.error || !practice.data?.ok) throw practice.error ?? new Error("Lesson practice failed");
      sessions.push(uuid(practice.data.sessionId));
    }
    const sessionId = sessions[0];
    const sessionList = sessions.map((item) => `'${item}'::uuid`).join(",");
    localSql(`begin;
      do $$ begin if not exists (select 1 from auth.users where id='${id}' and email like 'rating-six-%@example.test') then raise exception 'Not a synthetic fixture owner'; end if; end $$;
      update public.generated_questions set review_session_id='${sessionId}', job_id=(select id from public.ai_generation_jobs where owner_id='${id}' and review_session_id='${sessionId}' and status='ready' limit 1) where owner_id='${id}' and review_session_id in (${sessionList});
      update public.ai_generation_jobs set format='mixed', essay_count=1 where owner_id='${id}' and review_session_id='${sessionId}';
      update public.review_sessions set format='mixed', essay_count=1 where owner_id='${id}' and id='${sessionId}';
      with q as (insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,difficulty,ai_generated,ambiguous,blueprint_subject_id) select '${id}',j.id,'${sessionId}','essay',jsonb_build_object('type','essay','question','Explain the importance of lawful due process in professional practice.'),'easy',false,false,(select id from public.exam_blueprint_subjects where subject_code='criminal_law_jurisprudence' limit 1) from public.ai_generation_jobs j where j.owner_id='${id}' and j.review_session_id='${sessionId}' and j.status='ready' returning id) insert into public.generated_question_answers(owner_id,question_id,answer_payload) select '${id}',id,'{}'::jsonb from q;
      commit;`);
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.locator('input[name="password"]').first().fill(password);
    await page.getByRole("button", {name:"Sign in"}).click();
    await page.waitForURL(/\/dashboard/);
    await page.goto(`/review/${sessionId}`);
    await page.getByRole("button", {name:"Start Learning Mode"}).click();
    await Promise.race([page.waitForURL(/\/assessments\//),page.getByRole("link",{name:"Learning Mode Resume"}).waitFor()]);
    if (!page.url().includes("/assessments/")) await page.getByRole("link",{name:"Learning Mode Resume"}).click();
    await page.waitForURL(/\/assessments\//);
    const attemptId = uuid(new URL(page.url()).pathname.split("/").pop()!);
    await page.getByRole("heading",{name:"Questions",exact:true}).waitFor();
    const questions = await admin.from("assessment_attempt_questions").select("id,question_order,question_type").eq("attempt_id",attemptId).order("question_order");
    if (questions.error || !questions.data) throw questions.error ?? new Error("Question snapshots unavailable");
    const trueFalse = questions.data.filter((q)=>q.question_type === "true_false").slice(0,2);
    expect(trueFalse).toHaveLength(2);
    for (const [index, q] of trueFalse.entries()) {
      const key = await admin.from("assessment_attempt_answer_keys").select("answer_payload").eq("attempt_question_id",q.id).single();
      if (key.error || !key.data) throw key.error ?? new Error("Fixture key unavailable");
      const isTrue = String(key.data.answer_payload.correctAnswer).toLowerCase() === "true";
      const selected = (index === 0 ? isTrue : !isTrue) ? "True" : "False";
      await page.getByRole("button",{name:new RegExp(`^Question ${q.question_order},`)}).click();
      await page.getByRole("radio",{name:selected,exact:true}).check();
      await page.getByRole("button",{name:"Save response"}).click();
      await expect(page.getByText(index === 0 ? "Correct" : "Not quite", {exact:true})).toBeVisible();
    }
    const essay = questions.data.find((q)=>q.question_type === "essay");
    expect(essay).toBeTruthy();
    await page.getByRole("button",{name:new RegExp(`^Question ${essay!.question_order},`)}).click();
    await page.getByLabel("Essay response").fill("Due process supports fair procedures and protects legal rights.");
    await page.getByRole("button",{name:"Save response"}).click();
    await expect(page.getByText(/Answer saved|Response saved/)).toBeVisible();
    await page.getByRole("button",{name:/^Question \d+,/}).last().click();
    await page.getByRole("button",{name:"Submit assessment"}).click();
    await page.getByRole("button",{name:"Confirm submission"}).click();
    await page.waitForURL(/\/results/);
    const snap = await owner.from("assessment_rating_snapshots").select("id,policy_id,status,complete,overall_rating,subject_evidence").eq("attempt_id",attemptId).single();
    expect(snap.error).toBeNull();
    expect(snap.data?.complete).toBe(true);
    const evidence = snap.data!.subject_evidence as Array<{subjectName:string;eligibleAnswers:number;correctAnswers:number;incorrectAnswers:number;unansweredAnswers:number;pendingEssays:number;weightPercentage:number;weightedContribution:number}>;
    expect(evidence).toHaveLength(6);
    expect(evidence.every((subject)=>subject.eligibleAnswers > 0 && Number.isFinite(subject.weightedContribution))).toBe(true);
    for (const subject of evidence) expect(subject.weightedContribution).toBeCloseTo(subject.correctAnswers / subject.eligibleAnswers * subject.weightPercentage, 9);
    expect(Number(snap.data!.overall_rating)).toBeCloseTo(evidence.reduce((total,subject)=>total+subject.weightedContribution,0), 3);
    const originalScores = await owner.from("assessment_objective_scores").select("attempt_question_id,answered,is_correct,earned_points,possible_points").eq("attempt_id",attemptId).order("attempt_question_id");
    expect(originalScores.error).toBeNull();
    expect(evidence.reduce((n,subject)=>n+subject.correctAnswers,0)).toBe(1);
    expect(evidence.reduce((n,subject)=>n+subject.incorrectAnswers,0)).toBe(1);
    expect(evidence.reduce((n,subject)=>n+subject.unansweredAnswers,0)).toBeGreaterThan(0);
    expect(evidence.reduce((n,subject)=>n+subject.pendingEssays,0)).toBe(1);
    await expect(page.getByText("A simulated practice rating is available in Learning Analytics.")).toBeVisible();
    await page.goto("/analytics");
    await expect(page.getByText(/pending or failed essays excluded/).first()).toBeVisible();
    await expect(page.getByText(`${Number(snap.data!.overall_rating).toFixed(2)}% simulated rating`).first()).toBeVisible();
    const initialSnapshot = JSON.stringify(snap.data);
    const manifestPath = process.env.PHASE126_PRODUCTION_SERVER === "true"
      ? ".next/server/server-reference-manifest.json"
      : process.env.PHASE126_NORMAL_SERVER === "true"
        ? ".next/dev/server/server-reference-manifest.json"
        : ".next-phase7/dev/server/server-reference-manifest.json";
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {node: Record<string, {exportedName?: string}>};
    const actionId = Object.entries(manifest.node).find(([, item]) => item.exportedName === "createAssessmentRatingSnapshot")?.[0];
    if (!actionId) throw new Error("Snapshot action is not registered");
    await page.goto(`/review/${sessionId}`);
    const requests = await page.evaluate(async ({actionId, sessionId, attemptId}) => {
      async function request() {
        const response = await fetch(`/review/${sessionId}`, {method:"POST",headers:{"Next-Action":actionId,"Content-Type":"application/json",Accept:"text/x-component"},body:JSON.stringify([attemptId])});
        const body = await response.text();
        return {status:response.status, success:body.includes("Assessment rating snapshot saved.")};
      }
      const concurrent = await Promise.all(Array.from({length:5},request));
      return [...concurrent, await request()];
    }, {actionId,sessionId,attemptId});
    expect(requests.every((response)=>response.status === 200 && response.success)).toBe(true);
    const afterRepeat = await owner.from("assessment_rating_snapshots").select("id,policy_id,status,complete,overall_rating,subject_evidence").eq("attempt_id",attemptId);
    expect(afterRepeat.error).toBeNull();
    expect(afterRepeat.data).toHaveLength(1);
    expect(JSON.stringify(afterRepeat.data![0])).toBe(initialSnapshot);
    const finalScores = await owner.from("assessment_objective_scores").select("attempt_question_id,answered,is_correct,earned_points,possible_points").eq("attempt_id",attemptId).order("attempt_question_id");
    expect(finalScores.error).toBeNull();
    expect(finalScores.data).toEqual(originalScores.data);
    const snapshotId = uuid(snap.data!.id);
    const oldPolicyId = uuid(snap.data!.policy_id);
    localSql(`begin;
      do $$ declare old_row jsonb; current_row jsonb; new_policy uuid; rejected boolean := false;
      begin
        if not exists (select 1 from auth.users where id='${id}' and email like 'rating-six-%@example.test') then raise exception 'Not a synthetic fixture owner'; end if;
        select to_jsonb(s) into old_row from public.assessment_rating_snapshots s where id='${snapshotId}' and owner_id='${id}';
        update public.rating_policies set status='retired' where id='${oldPolicyId}';
        insert into public.rating_policies(policy_code,version,title,overall_benchmark,subject_minimum,deferred_retake_minimum,status,effective_on,calculation_method,display_precision,verification_status,verification_note)
        select policy_code,(select max(version)+1 from public.rating_policies where policy_code=p.policy_code),title,overall_benchmark,subject_minimum,deferred_retake_minimum,'draft',effective_on,calculation_method,display_precision,verification_status,verification_note from public.rating_policies p where id='${oldPolicyId}' returning id into new_policy;
        insert into public.rating_policy_subject_weights(policy_id,blueprint_subject_id,weight_percentage,sort_order) select new_policy,blueprint_subject_id,weight_percentage,sort_order from public.rating_policy_subject_weights where policy_id='${oldPolicyId}';
        update public.rating_policies set status='active' where id=new_policy;
        begin update public.rating_policies set title='changed' where id='${oldPolicyId}'; exception when raise_exception then rejected:=true; end;
        if not rejected then raise exception 'Retired definition was mutable'; end if;
        select to_jsonb(s) into current_row from public.assessment_rating_snapshots s where id='${snapshotId}' and owner_id='${id}';
        if old_row is distinct from current_row or (current_row->>'policy_id')::uuid <> '${oldPolicyId}'::uuid then raise exception 'Historical snapshot changed'; end if;
      end $$;
      rollback;`);
  } finally {
    const deleted = await admin.auth.admin.deleteUser(id);
    if (deleted.error) throw deleted.error;
  }
});
