import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { MockConfiguration } from "@/components/mock-exams/configuration";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
export default function MockExamsPage({ searchParams }: { searchParams: Promise<{error?: string}> }) {
 return <Suspense fallback={<p>Loading examinations?</p>}><Content searchParams={searchParams}/></Suspense>;
}
async function Content({searchParams}: {searchParams:Promise<{error?:string}>}) {
 await connection(); const user=await getAuthenticatedUser(); if(!user) redirect("/login");
 const db=await createClient(), trusted=createTrustedServerClient(); if(!db||!trusted) redirect("/login");
 const {data:policy}=await db.from("rating_policies").select("id").eq("status","active").single();
 const [{data:weights},{data:bank,error:bankError},{data:history},{data:ratings}]=await Promise.all([
 db.from("rating_policy_subject_weights").select("blueprint_subject_id,weight_percentage,sort_order,exam_blueprint_subjects(official_name)").eq("policy_id",policy?.id ?? ""),
 trusted.from("mock_exam_question_bank").select("id,subject_id").or(`test_owner.is.null,test_owner.eq.${user.id}`),
 db.from("mock_examinations").select("attempt_id,configuration,created_at,policy_id,assessment_attempts(status)").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(100),
 db.from("assessment_rating_snapshots").select("attempt_id,overall_rating,complete,subject_evidence").eq("owner_id",user.id),
 ]);
 if(bankError||!weights||weights.length!==6) return <p role="alert">Mock examination configuration is unavailable.</p>;
 const subjects=weights.map(w=>({id:w.blueprint_subject_id,name:(w.exam_blueprint_subjects as unknown as {official_name:string}).official_name,weightPercentage:Number(w.weight_percentage),sortOrder:w.sort_order,available:(bank??[]).filter(q=>q.subject_id===w.blueprint_subject_id).length}));
 const error=(await searchParams).error;
 type SubjectEvidence={subjectId:string;subjectName:string;subjectPercentage:number|null;incorrectAnswers:number;unansweredAnswers:number};
 const recurring=new Map<string,{name:string;incorrect:number;unanswered:number;exams:number}>();
 for(const h of history??[]) for(const e of (ratings?.find(r=>r.attempt_id===h.attempt_id)?.subject_evidence??[]) as SubjectEvidence[]) {
 const r=recurring.get(e.subjectId)??{name:e.subjectName,incorrect:0,unanswered:0,exams:0};r.incorrect+=e.incorrectAnswers;r.unanswered+=e.unansweredAnswers;if(e.incorrectAnswers>0)r.exams++;recurring.set(e.subjectId,r);
 }
 return <AppShell fullName={user.user_metadata.full_name || "Reviewer"} email={user.email}><main className="mx-auto grid max-w-6xl gap-6 p-5"><h1 className="text-2xl font-semibold">Comprehensive Mock Board Examination</h1>{error&&<p role="alert">Examination could not start: {error.replaceAll("_"," ")}. Check availability and try again.</p>}<MockConfiguration subjects={subjects}/><section className="grid gap-3"><h2 className="text-xl font-semibold">Previous mock examinations</h2><p className="text-sm text-secondary">Compare only matching question counts, duration, scope, selection version and policy. Repeated exposure may affect results. Ratings are stored snapshots, never recomputed using a newer policy.</p>{(history??[]).map((h,index)=>{const c=h.configuration as {questionCount:number;durationMinutes:number;subjectId:string|null;selectionVersion:string}; const rating=ratings?.find(r=>r.attempt_id===h.attempt_id); const previous=history?.slice(index+1).find(p=>p.policy_id===h.policy_id&&JSON.stringify(p.configuration)===JSON.stringify(h.configuration)); const prior=ratings?.find(r=>r.attempt_id===previous?.attempt_id); const status=(h.assessment_attempts as unknown as {status:string}).status; return <article key={h.attempt_id} className="rounded border border-border p-4"><Link className="text-highlight underline" href={`/assessments/${h.attempt_id}`}>{status==="in_progress"?"Resume examination":"View results"} ? {new Date(h.created_at).toLocaleString("en-PH")}</Link><p>{c.questionCount} questions ? {c.durationMinutes} minutes ? {c.subjectId?"Subject-specific":"Six-subject"} ? {status}</p><p>Simulated rating: {rating?.complete?`${Number(rating.overall_rating).toFixed(2)}%`:"Insufficient six-subject evidence"}</p><p>{rating?.complete&&prior?.complete?`Change from comparable exam: ${(Number(rating.overall_rating)-Number(prior.overall_rating)).toFixed(2)} percentage points`:"No comparable complete rating evidence"}</p><ul className="text-sm">{((rating?.subject_evidence??[]) as SubjectEvidence[]).filter(e=>e.subjectPercentage!==null).map(e=>{const old=((prior?.subject_evidence??[]) as SubjectEvidence[]).find(p=>p.subjectId===e.subjectId);return <li key={e.subjectId}>{e.subjectName}: {e.subjectPercentage!.toFixed(2)}%{old?.subjectPercentage!=null?` ? change ${(e.subjectPercentage!-old.subjectPercentage).toFixed(2)} percentage points`:" ? no comparable subject evidence"}</li>;})}</ul></article>;})}{!history?.length&&<p>No mock examinations yet.</p>}</section><section><h2 className="text-xl font-semibold">Recurring mistake observations</h2><p className="text-sm text-secondary">Counts from up to 100 stored examinations, without normalizing different configurations. Repeated exposure is not independent evidence. Unanswered questions do not establish lack of knowledge.</p>{[...recurring.values()].sort((a,b)=>b.incorrect-a.incorrect).map(r=><p key={r.name}>{r.name}: {r.incorrect} incorrect across {r.exams} examinations; {r.unanswered} unanswered.</p>)}</section></main></AppShell>;
}
