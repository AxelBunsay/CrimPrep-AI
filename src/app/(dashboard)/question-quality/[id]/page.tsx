import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getQualityContext } from "@/lib/question-quality/context";
import { reviewQuestionQuality } from "@/app/actions/question-quality";
import { RevisionEditor } from "@/components/question-quality/revision-editor";
import type { QualityQuestion, QualityIssue } from "@/lib/question-quality/validation";
import { observedDifficulty } from "@/lib/question-quality/validation";
export default function QuestionPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string;saved?:string}>}) {
 return <Suspense fallback={<p>Loading protected review...</p>}><Content params={params} searchParams={searchParams}/></Suspense>;
}
async function Content({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string;saved?:string}>}) {
 await connection();const ctx=await getQualityContext();if(!ctx)return <p role="alert">Academic reviewer access required.</p>;
 const {id}=await params;const {data:q}=await ctx.client.from("question_quality_versions").select("*").eq("id",id).maybeSingle();if(!q)return <p role="alert">Question unavailable.</p>;
 const {data:history}=await ctx.client.from("question_quality_history").select("to_state,note,occurred_at,actor_id").eq("question_id",id).order("state_version");
 const raw=q.question as QualityQuestion;
 const input={...raw,options:Array.isArray(raw.options)?raw.options.filter(o=>typeof o==="string"):[],sources:Array.isArray(raw.sources)?raw.sources.filter(s=>s&&typeof s.title==="string"&&typeof s.url==="string"):[]} as QualityQuestion;
 const messages=await searchParams;const issues=(q.validation?.issues??[]) as QualityIssue[];
 const [mappingResult,competencyResult,bloomResult]=await Promise.all([
  ctx.trusted.from("competency_lesson_mappings").select("competency_id").eq("lesson_id",q.lesson_id).eq("revision_id",q.revision_id),
  ctx.trusted.from("exam_competencies").select("id,title").eq("blueprint_subject_id",input.subjectId),
  ctx.trusted.from("bloom_cognitive_levels").select("id,level_name").order("level_order"),
 ]);
 const mapped=new Set((mappingResult.data??[]).map(m=>m.competency_id));
 const competencies=(competencyResult.data??[]).filter(c=>mapped.has(c.id));const blooms=bloomResult.data??[];
 const checks={factualAccuracy:"Factual accuracy and unsupported claims checked",answerDefensibility:"Exactly one defensible answer or complete answer set checked",sourceCurrency:"Exact sources and applicable revisions checked",subjectAlignment:"Subject alignment checked",competencyAlignment:"Competency alignment checked",cognitiveClassification:"Cognitive classification reviewed",difficultyBasis:"Difficulty basis recorded without equating Bloom with difficulty",duplicatePurpose:"Duplicate candidates and distinct learning purpose reviewed",originality:"Original practice content and citation rights checked",academicSafety:"Academic, lawful and prevention-oriented content checked"};
 const {data:sample,error:evidenceError}=await ctx.trusted.rpc("question_quality_empirical",{p_id:id});
 const evidence=evidenceError||!sample?null:observedDifficulty(Number(sample.answered),Number(sample.correct));
 return <main className="mx-auto grid max-w-5xl gap-5 p-5"><Link href="/question-quality" className="text-highlight underline">Question review queue</Link><h1 className="text-2xl font-semibold">Academic question review</h1><p>Revision {q.version} | State: <strong>{q.state.replaceAll("_"," ")}</strong></p>{q.test_owner&&<p className="text-warning">Synthetic test content. Approval here is test evidence, not genuine academic verification.</p>}{messages.error&&<p role="alert">Review requirements were not met or this version changed. Refresh and check the validation and review evidence.</p>}{messages.saved&&<p role="status">Review transition recorded.</p>}
 <section className="grid gap-2 rounded border border-border p-4"><h2 className="text-xl">{input.prompt}</h2><ul>{input.options.map((o,i)=><li key={i}>{o}</li>)}</ul><p>Protected reviewer answer: {Array.isArray(input.answer)?input.answer.join("; "):String(input.answer)}</p><p>Explanation: {input.explanation}</p><p>Competency: {competencies.find(c=>c.id===input.competencyId)?.title??"Alignment unavailable"}. Cognitive classification: {blooms.find(b=>b.id===input.bloomLevelId)?.level_name??"Unclassified"}.</p><p>Difficulty: {input.difficulty} ({input.difficultyBasis}). Empirical evidence: {evidence?`${evidence.status.replaceAll("_"," ")}; ${evidence.correct} correct of ${evidence.answered} learners with answered evidence`:"unavailable"}; no calibrated difficulty is inferred.</p>{input.sources.map((s,i)=><p key={i}><a className="text-highlight underline" href={s.url.startsWith("https://")?s.url:undefined} rel="noreferrer" target="_blank">{s.title}</a> | {s.locator} | applicable revision: {s.revisionDate??"not established"}</p>)}</section>
 <section><h2 className="font-semibold">Automated checks</h2><p>Structural result: {q.validation?(q.validation.structuralPass?"passed; academic review still required":"failed"):"not run"}. No AI academic verification performed.</p><ul>{issues.map((i,n)=><li key={n}>{i.severity}: {i.code} - {i.detail}</li>)}</ul></section>
 <form action={reviewQuestionQuality} className="grid gap-3 rounded border border-border p-4"><input type="hidden" name="id" value={q.id}/><input type="hidden" name="expected" value={q.state_version}/>
 {["draft","validation_failed","requires_academic_review"].includes(q.state)&&<button name="action" value="validate" formNoValidate className="rounded border p-3">Run structural validation</button>}
 {q.state==="requires_academic_review"&&<fieldset className="grid gap-2"><legend>Academic review attestations</legend>{Object.entries(checks).map(([key,label])=><label key={key}><input type="checkbox" name={key} required/> {label}</label>)}</fieldset>}
 {["requires_academic_review","approved","published"].includes(q.state)&&<><label>Review evidence and source-specific reasoning<textarea name="note" required minLength={30} maxLength={4000} className="block w-full rounded border border-border bg-background p-3"/></label>{q.state==="requires_academic_review"&&<button name="action" value="approve" className="rounded bg-accent p-3">Record academic approval</button>}{q.state==="approved"&&<button name="action" value="publish" className="rounded bg-accent p-3">Publish approved version</button>}{["approved","published"].includes(q.state)&&<button name="action" value="retire" className="rounded border p-3">Retire version</button>}</>}
 </form>{mappingResult.error||competencyResult.error||bloomResult.error?<p role="alert">Curriculum metadata is unavailable. Draft editing is temporarily unavailable.</p>:<RevisionEditor key={q.id} parentId={q.id} initial={input} competencies={competencies} blooms={blooms}/>}<section><h2 className="font-semibold">Review history</h2>{(history??[]).map((h,i)=><p key={i}>{h.occurred_at}: {h.to_state} - {h.note??"Draft created"}</p>)}</section>
 </main>;
}
