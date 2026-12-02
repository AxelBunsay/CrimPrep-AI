"use client";

import { useActionState } from "react";
import { createTopic, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function TopicForm({ subjects }: { subjects: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState(createTopic, undefined as WorkspaceActionState);
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold text-primary">Add a topic or subtopic</h2>
      <select name="subjectId" required className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary"><option value="">Select subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
      <input name="title" required maxLength={120} placeholder="Topic title" className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <textarea name="description" maxLength={500} rows={2} placeholder="Optional description" className="rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-10 w-fit rounded-md border border-accent/40 px-4 text-xs font-semibold text-highlight disabled:opacity-60">{pending ? "Saving..." : "Add topic"}</button>
    </form>
  );
}
