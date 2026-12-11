"use client";

import { useState } from "react";
import { calculateManualWeightedRating } from "@/app/actions/weighted-ratings";
import type { ExaminationRatingResult } from "@/lib/ratings/examination";

export function RatingSimulator({ subjects, policy, initialResult, history }: {
  subjects: Array<{ id:string; code:string; name:string; weight:number }>;
  policy: { id:string; code:string; version:number; overallBenchmark:number; subjectMinimum:number; deferredRetakeMinimum:number };
  initialResult: ExaminationRatingResult | null;
  history: Array<{id: string; subject_scores: Record<string, number>; calculated_at: string; policy_id: string}>;
}) {
  const [scores,setScores]=useState<Record<string,string>>(() => Object.fromEntries(subjects.map((subject)=>[subject.id,"75"])));
  const [result,setResult]=useState<ExaminationRatingResult|null>(initialResult);
  const [message,setMessage]=useState("");

  async function calculate() {
    const values = Object.values(scores);
    if (values.length !== 6 || values.some((value) => value.trim() === "" || !/^\d+$/.test(value) || Number(value) > 100)) {
      setResult(null);
      setMessage("Enter a whole number from 0 to 100 for each subject.");
      return;
    }
    const response=await calculateManualWeightedRating(Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Number(value)])));
    setMessage(response.error ?? "");
    if(response.result)setResult(response.result);
  }
  function reset() {
    setMessage("");
    setScores(Object.fromEntries(subjects.map((subject)=>[subject.id,"75"])));
    setResult(null);
  }

  return <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-highlight">Hypothetical practice estimate</p><h2 className="mt-1 text-base font-semibold text-primary">{policy.code} v{policy.version}</h2></div>
        <button type="button" onClick={reset} className="h-9 rounded-md border border-border px-3 text-xs text-primary">Reset scores</button>
      </div>
      <p className="mt-2 text-xs text-secondary">Application-defined simulation only. It does not claim an official PRC pass/fail conversion.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((subject)=><label key={subject.id} className="rounded-md border border-border bg-background/40 p-3 text-xs text-secondary">
          <span className="block font-semibold text-primary">{subject.name}</span>
          <span className="mt-1 block">{subject.weight}% weight</span>
          <input type="number" min="0" max="100" value={scores[subject.id] ?? ""} onChange={(event)=>setScores((current)=>({...current,[subject.id]:event.target.value}))} className="mt-3 h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-primary" />
        </label>)}
      </div>
      <button type="button" onClick={()=>void calculate()} className="mt-4 h-11 rounded-md bg-accent px-5 text-sm font-semibold text-primary">Calculate weighted rating</button>
      {message?<p role="status" className="mt-3 text-xs text-highlight">{message}</p>:null}
    </section>

    {history.length ? <section className="rounded-lg border border-border bg-card p-5"><h2 className="font-semibold text-primary">Reopen saved simulation</h2><div className="mt-3 flex flex-wrap gap-2">{history.filter((item) => item.policy_id === policy.id).map((item) => <button type="button" key={item.id} className="rounded border border-border px-3 py-2 text-xs text-primary" onClick={() => { setScores(Object.fromEntries(subjects.map((subject) => [subject.id, item.subject_scores[subject.id] === undefined ? "" : String(item.subject_scores[subject.id])]))); setResult(null); setMessage("Saved scores loaded. Calculate to save a new simulation."); }}>Load {new Date(item.calculated_at).toLocaleString()}</button>)}</div></section> : null}
    {result?<section className="grid gap-4 rounded-lg border border-border bg-card p-5">
      <div><p className="text-xs text-secondary">Overall simulated weighted rating</p><p className="mt-2 text-3xl font-semibold text-primary">{result.overallRating===null?"Incomplete":`${result.overallRating.toFixed(2)}%`}</p><p className="mt-2 text-sm text-secondary">{result.status.replaceAll("_"," ")}</p></div>
      {result.gapToOverallBenchmark!==null?<p className="text-xs text-secondary">Gap to 75%: {result.gapToOverallBenchmark>0?`${result.gapToOverallBenchmark.toFixed(2)} percentage points remaining`:"Benchmark met"}</p>:null}
      <div className="grid gap-2">
        {result.subjects.map((subject)=><div key={subject.subjectId} className="grid gap-1 rounded-md border border-border px-3 py-2 sm:grid-cols-[minmax(0,1fr)_100px_100px]">
          <span className="text-sm text-primary">{subject.subjectName}</span>
          <span className="text-xs text-secondary">{subject.subjectPercentage===null?"No evidence":`${subject.subjectPercentage.toFixed(2)}%`}</span>
          <span className="text-xs text-secondary">{subject.weightedContribution===null?"—":`${subject.weightedContribution.toFixed(2)} weighted points`}</span>
        </div>)}
      </div>
      {result.belowMinimumSubjectNames.length?<p className="text-xs text-warning">Below 60%: {result.belowMinimumSubjectNames.join(", ")}</p>:null}
      {result.improvementRequirements.length?<div className="text-xs text-secondary">{result.improvementRequirements.map((item)=><p key={item.subjectName}>{item.subjectName}: {item.gapPercentage.toFixed(2)} percentage points to 60%</p>)}</div>:null}
    </section>:<p className="rounded-lg border border-dashed border-border p-6 text-sm text-secondary">Enter all six subject percentages to calculate a complete simulated rating.</p>}
  </div>;
}
