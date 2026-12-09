import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getQualityContext } from "@/lib/question-quality/context";
import { AppShell } from "@/components/layout/app-shell";
type QueueParams={state?:string;subject?:string;page?:string;error?:string};
export default function QualityPage({searchParams}:{searchParams:Promise<QueueParams>}) {
 return <Suspense fallback={<p>Loading question review...</p>}><Content searchParams={searchParams}/></Suspense>;
}
async function Content({searchParams}:{searchParams:Promise<QueueParams>}) {
 await connection();const ctx=await getQualityContext();if(!ctx)return <main className="p-8"><h1>Question Quality Review</h1><p role="alert">Access is restricted to designated academic reviewers. No question answers are available here.</p></main>;
 const params=await searchParams;const page=Math.max(1,Math.min(100,Math.floor(Number(params.page)||1)));
 const {data:subjects}=await ctx.client.from("exam_blueprint_subjects").select("id,official_name").order("sort_order");
 const subject=subjects?.some(s=>s.id===params.subject)?params.subject:undefined;
 const pageHref=(p:number)=>`?${new URLSearchParams({page:String(p),state:params.state??"",subject:subject??""})}`;
 let query=ctx.client.from("question_quality_versions").select("id,version,state,question,origin,audit,validation",{count:"exact"}).order("created_at",{ascending:false}).order("id").range((page-1)*25,page*25-1);
 if(subject)query=query.eq("question->>subjectId",subject);
 if(params.state && ["draft","validation_failed","requires_academic_review","approved","published","retired"].includes(params.state))query=query.eq("state",params.state);
 const {data,count,error}=await query;
 return <AppShell fullName="Question reviewer" email={ctx.user.email}><main className="mx-auto grid max-w-6xl gap-5 p-5"><h1 className="text-2xl font-semibold">Question Quality Review</h1><p>Structural validation cannot establish factual accuracy, defensible answers or academic safety. Publication requires a recorded academic review.</p>{ctx.scope==="synthetic"&&<p role="status">Synthetic reviewer workspace: test approvals are not genuine academic verification and cannot publish shared content.</p>}{(error||params.error)&&<p role="alert">The request could not be completed. Check your review access and refresh.</p>}
 <form className="flex flex-wrap gap-3"><label>Review state<select name="state" defaultValue={params.state??""} className="ml-2 rounded border border-border bg-background p-2"><option value="">All states</option>{["draft","validation_failed","requires_academic_review","approved","published","retired"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label><label>Subject<select name="subject" defaultValue={subject??""} className="ml-2 rounded border border-border bg-background p-2"><option value="">All subjects</option>{(subjects??[]).map(s=><option key={s.id} value={s.id}>{s.official_name}</option>)}</select></label><button className="rounded border p-2">Filter</button></form>
 <a href="/api/question-quality/audit" className="text-highlight underline">Download record-level eligibility audit</a><p>{count??0} question versions; page {page}</p>
 {(data??[]).map(q=><article key={q.id} className="rounded border border-border bg-card p-4"><Link className="font-semibold text-highlight underline" href={`/question-quality/${q.id}`}>{String(q.question.prompt??"Malformed question")}</Link><p>Revision {q.version} | {q.state.replaceAll("_"," ")} | {q.origin}</p><p className="text-sm text-secondary">{q.audit?.primaryReason?.replaceAll("_"," ")??"New original draft"}</p>{q.state==="validation_failed"&&<ul>{((q.validation?.issues??[]) as Array<{code:string;detail:string;severity:string}>).filter(i=>i.severity==="error").map((issue,i)=><li key={i}>{issue.code}: {issue.detail}</li>)}</ul>}</article>)}<div className="flex gap-4">{page>1&&<Link href={pageHref(page-1)}>Previous page</Link>}{page*25<(count??0)&&<Link href={pageHref(page+1)}>Next page</Link>}</div>
 </main></AppShell>;
}
