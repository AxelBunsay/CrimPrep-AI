"use client";

import { useActionState } from "react";
import { createSection, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function ChapterForm({ materials, topics }: {
  materials: Array<{ id: string; title: string }>;
  topics: Array<{ id: string; title: string }>;
}) {
  const [state, action, pending] = useActionState(createSection, undefined as WorkspaceActionState);
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold text-primary">Add a chapter or coverage section</h2>
      <select name="materialId" required className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary"><option value="">Select book or material</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}</select>
      <input name="title" required maxLength={120} placeholder="Chapter title" className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <select name="topicId" className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary"><option value="">No topic link</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</select>
      <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs text-secondary">PDF page start</label><input name="pdfPageStart" type="number" min="1" className="h-10 w-full rounded-md border border-border bg-background/60 px-3 text-sm text-primary" /></div><div><label className="mb-1 block text-xs text-secondary">PDF page end</label><input name="pdfPageEnd" type="number" min="1" className="h-10 w-full rounded-md border border-border bg-background/60 px-3 text-sm text-primary" /></div></div>
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
      {state?.fieldErrors ? <p role="alert" className="text-xs text-error">Check the chapter title and PDF page range.</p> : null}
      <button type="submit" disabled={pending} className="h-10 w-fit rounded-md border border-accent/40 px-4 text-xs font-semibold text-highlight disabled:opacity-60">{pending ? "Saving..." : "Add chapter"}</button>
    </form>
  );
}
