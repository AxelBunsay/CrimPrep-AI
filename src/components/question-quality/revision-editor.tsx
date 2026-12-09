"use client";
import { useState } from "react";
import { createQuestionRevision } from "@/app/actions/question-quality";
import type { QualityQuestion } from "@/lib/question-quality/validation";
export function RevisionEditor({parentId,initial,competencies,blooms}: {parentId:string;initial:QualityQuestion;competencies:Array<{id:string;title:string}>;blooms:Array<{id:string;level_name:string}>}) {
 const [q,setQ]=useState(initial);
 const field="block w-full rounded border border-border bg-background p-2";
 return <details className="rounded border border-border p-4"><summary>Create revised draft (preserves this version)</summary><form action={createQuestionRevision} className="mt-4 grid gap-3">
 <input type="hidden" name="parentId" value={parentId}/><input type="hidden" name="question" value={JSON.stringify(q)}/>
 <label>Question format<select className={field} value={q.type} onChange={e=>setQ({...q,type:e.target.value as QualityQuestion["type"]})}>{!["multiple_choice","true_false","multiple_response","identification"].includes(q.type)&&<option value={q.type}>Unsupported format: {q.type} (choose a replacement)</option>}{["multiple_choice","true_false","multiple_response","identification"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
 <label>Question stem<textarea className={field} value={q.prompt} onChange={e=>setQ({...q,prompt:e.target.value})}/></label>
 <label>Options (one per line)<textarea className={field} value={(q.options??[]).join("\n")} onChange={e=>setQ({...q,options:e.target.value.split("\n").filter(Boolean)})}/></label>
 <label>Correct answer (one per line for multiple response)<textarea className={field} value={Array.isArray(q.answer)?q.answer.join("\n"):q.answer} onChange={e=>setQ({...q,answer:q.type==="multiple_response"?e.target.value.split("\n").filter(Boolean):e.target.value})}/></label>
 <label>Explanation<textarea className={field} value={q.explanation} onChange={e=>setQ({...q,explanation:e.target.value})}/></label>
 <label>Revision-linked competency<select className={field} value={q.competencyId} onChange={e=>setQ({...q,competencyId:e.target.value})}>{competencies.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
 <label>Cognitive classification<select className={field} value={q.bloomLevelId} onChange={e=>setQ({...q,bloomLevelId:e.target.value})}>{blooms.map(b=><option key={b.id} value={b.id}>{b.level_name}</option>)}</select></label>
 <label>Author-estimated difficulty<select className={field} value={q.difficulty} onChange={e=>setQ({...q,difficulty:e.target.value as QualityQuestion["difficulty"],difficultyBasis:e.target.value==="unclassified"?"unclassified":"author_estimated"})}>{["unclassified","easy","moderate","difficult"].map(v=><option key={v}>{v}</option>)}</select></label>
 {q.sources.map((source,i)=><fieldset key={i} className="grid gap-2 border border-border p-3"><legend>Source {i+1}</legend>{(["title","url","locator","revisionDate"] as const).map(key=><label key={key}>{({title:"Source title",url:"Primary source URL",locator:"Exact section or page",revisionDate:"Applicable revision date (leave blank if unknown)"})[key]}<input className={field} type={key==="revisionDate"?"date":key==="url"?"url":"text"} value={source[key]??""} onChange={e=>setQ({...q,sources:q.sources.map((s,n)=>n===i?{...s,[key]:key==="revisionDate"?(e.target.value||null):e.target.value,verificationStatus:"unverified"}:s)})}/></label>)}<label><input type="checkbox" checked={source.verificationStatus==="verified"} onChange={e=>setQ({...q,sources:q.sources.map((s,n)=>n===i?{...s,verificationStatus:e.target.checked?"verified":"unverified"}:s)})}/> Source text and exact locator checked for this revision</label><button type="button" className="justify-self-start underline" onClick={()=>setQ({...q,sources:q.sources.filter((_,n)=>n!==i)})}>Remove source {i+1}</button></fieldset>)}
 <button type="button" className="justify-self-start underline" onClick={()=>setQ({...q,sources:[...q.sources,{title:"",url:"",locator:"",revisionDate:null,verificationStatus:"unverified"}]})}>Add source reference</button>
 <p className="text-sm text-secondary">The new revision keeps the linked curriculum. Saving and automated validation do not approve its academic content.</p><button className="rounded bg-accent p-3">Save new draft revision</button>
 </form></details>;
}
