import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient,createTrustedServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { MistakeRetryButton } from "@/components/review/mistake-retry-button";

export default function MistakesPage() {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading mistakes...</p></main>}><MistakesContent /></Suspense>;
}

async function MistakesContent() {
  await connection();
  const user=await getAuthenticatedUser();
  if(!user) redirect("/login");
  const supabase=await createClient();
  const trusted=createTrustedServerClient();
  if(!supabase||!trusted) redirect("/login?auth_error=configuration");
  const [{data:profile},{data:attempts}] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
    trusted.from("assessment_attempts").select("id,review_session_id,status,mode_code,submitted_at").eq("owner_id",user.id).in("status",["submitted","expired"]).order("submitted_at",{ascending:false}).limit(20),
  ]);
  const attemptIds=(attempts??[]).map((attempt)=>attempt.id);
  const [{data:questions},{data:scores},{data:keys},{data:responses}] = attemptIds.length ? await Promise.all([
    trusted.from("assessment_attempt_questions").select("id,attempt_id,question_order,question_type,question_payload,subject_label,blueprint_subject_id").eq("owner_id",user.id).in("attempt_id",attemptIds).order("question_order"),
    trusted.from("assessment_objective_scores").select("attempt_question_id,answered,is_correct").eq("owner_id",user.id).in("attempt_id",attemptIds),
    trusted.from("assessment_attempt_answer_keys").select("attempt_question_id,answer_payload").eq("owner_id",user.id).in("attempt_id",attemptIds),
    trusted.from("assessment_responses").select("attempt_question_id,response_payload").eq("owner_id",user.id).in("attempt_id",attemptIds),
  ]) : [{data:[]},{data:[]},{data:[]},{data:[]}];
  const scoreMap=new Map((scores??[]).map((score)=>[score.attempt_question_id,score]));
  const keyMap=new Map((keys??[]).map((key)=>[key.attempt_question_id,key.answer_payload]));
  const responseMap=new Map((responses??[]).map((response)=>[response.attempt_question_id,response.response_payload]));
  const mistakes=(questions??[]).filter((question)=>{
    const score=scoreMap.get(question.id);
    return Boolean(score && ((score.answered && score.is_correct===false) || score.answered===false));
  }).slice(0,100);
  const fullName=profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  return <AppShell fullName={fullName} email={user.email}>
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Mistake recovery</p><h1 className="mt-2 text-3xl font-semibold text-primary">Mistake Review</h1><p className="mt-2 text-sm text-secondary">Incorrect and unanswered objective responses from submitted attempts. Protected answers are disclosed only after finalization.</p></header>
      <section className="mt-6 grid gap-3">
        {mistakes.length?mistakes.map((question)=>{
          const score=scoreMap.get(question.id);
          const payload=question.question_payload as Record<string,unknown>;
          const answer=keyMap.get(question.id) as Record<string,unknown>|undefined;
          const response=responseMap.get(question.id);
          return <article key={question.id} className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-highlight">{question.subject_label} · {question.question_type.replaceAll("_"," ")}</p>
            <h2 className="mt-2 text-sm font-semibold leading-6 text-primary">{String(payload.question??payload.prompt??"Question")}</h2>
            <div className="mt-3 grid gap-2 text-xs"><p className="text-secondary">Previous response: <span className="text-primary">{response==null?"Unanswered":typeof response==="string"?response:JSON.stringify(response)}</span></p>{answer?<p className="text-secondary">Correct answer: <span className="text-success">{typeof answer.correctAnswer==="string"?answer.correctAnswer:JSON.stringify(answer.correctAnswers??answer.correctAnswer??"")}</span></p>:null}{answer?.explanation?<p className="text-secondary">{String(answer.explanation)}</p>:null}</div>
            <p className="mt-3 text-[10px] text-secondary">{score?.answered===false?"Unanswered":score?.is_correct===false?"Incorrect":"Historical response"}</p>
            {score?.is_correct===false || score?.answered===false ? <MistakeRetryButton attemptQuestionId={question.id} /> : null}
          </article>;
        }):<p className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-secondary">No incorrect or unanswered submitted responses found.</p>}
      </section>
    </main>
  </AppShell>;
}
