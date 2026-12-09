"use client";
import { useState } from "react";
import { startMockExamination } from "@/app/actions/mock-exams";
import { largestSupportedMock, MOCK_PRESETS, planMockExam, type MockSubject } from "@/lib/mock-exams/planning";
export function MockConfiguration({ subjects }: { subjects: MockSubject[] }) {
  const [subject, setSubject] = useState("");
  const [count, setCount] = useState(largestSupportedMock(subjects) || 6);
  const selected = subject ? subjects.filter(s => s.id === subject).map(s => ({...s, weightPercentage: 100})) : subjects;
  const noPublishedQuestions = selected.every(s => s.available === 0);
  const plan = planMockExam(Number.isSafeInteger(count) && count > 0 ? count : 0, selected);
  return <section className="grid gap-4 rounded-lg border border-border bg-card p-5">
    <h2 className="text-xl font-semibold">Configure practice examination</h2>
    <p className="text-sm text-secondary">Application-defined practice configurations, not official PRC lengths, schedules, grades, or predictions. Only academically approved and published question versions are eligible. Automated validation does not publish questions. No difficulty filter is offered.</p>
    <div className="flex flex-wrap gap-2">{MOCK_PRESETS.map((n,i) => <button key={n} type="button" disabled={!planMockExam(n,selected).supported} onClick={() => setCount(n)} className="rounded border border-border p-3 disabled:opacity-50">{["Quick Mock","Standard Mock","Extended Mock"][i]}: {n} questions{!planMockExam(n,selected).supported ? " ? unavailable" : ""}</button>)}</div>
    <form action={startMockExamination} className="grid gap-4">
      <label>Examination scope<select name="subject" value={subject} onChange={e => {setSubject(e.target.value); setCount(e.target.value ? subjects.find(s=>s.id===e.target.value)!.available : largestSupportedMock(subjects));}} className="mt-1 block w-full rounded border border-border bg-background p-2"><option value="">Comprehensive ? all six subjects</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Custom question count<input type="number" name="count" min={1} max={180} value={count || ""} onChange={e=>setCount(Number(e.target.value))} required className="ml-3 rounded border border-border bg-background p-2" /></label>
      <label>Duration in minutes<input type="number" name="minutes" min={1} max={360} defaultValue={30} required className="ml-3 rounded border border-border bg-background p-2" /></label>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Subject</th><th>Weight</th><th>Available</th><th>Requested</th><th>Shortage</th>{MOCK_PRESETS.map(n=><th key={n}>{n} shortage</th>)}</tr></thead><tbody>{plan.allocation.map(row=><tr key={row.id}><td className="py-2">{selected.find(s=>s.id===row.id)!.name}</td><td>{selected.find(s=>s.id===row.id)!.weightPercentage}%</td><td>{row.available}</td><td>{row.count}</td><td>{row.shortage}</td>{MOCK_PRESETS.map(n=><td key={n}>{planMockExam(n,selected).allocation.find(r=>r.id===row.id)!.shortage}</td>)}</tr>)}</tbody></table></div>
      <p className="text-sm text-secondary">Largest supported configuration: {largestSupportedMock(selected)} questions. Repeated lesson copies and generic questions shared across subjects are excluded. Unavailable configurations require reviewed question-bank expansion.</p>
      {!plan.supported && <p role="alert">{noPublishedQuestions ? "New mock examinations are unavailable: no academically approved and published questions are available for this scope. Existing attempts and results remain accessible below. Academic review and publication are required before new examinations can start." : "Insufficient unique questions or incomplete subject coverage. Choose a supported count; weights are never redistributed."}</p>}
      <button disabled={!plan.supported || count > 180} className="rounded bg-accent p-3 font-semibold disabled:opacity-40">Start mock examination</button>
    </form>
  </section>;
}
