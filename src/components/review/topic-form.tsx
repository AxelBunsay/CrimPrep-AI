"use client";

import { useActionState } from "react";
import { createTopic, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function TopicForm({ subjects }: { subjects: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState(createTopic, undefined as WorkspaceActionState);
  return (
    <form action={action} className="mt-4 grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold text-primary">Add a topic or subtopic</h2>
      <label htmlFor="topic-subject-id" className="text-sm font-medium text-primary">Subject</label>
      <select id="topic-subject-id" name="subjectId" required className="h-10 w-full min-w-0 rounded-md border border-border bg-background/60 px-3 text-sm text-primary"><option value="">Select subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
      <label htmlFor="topic-title" className="text-sm font-medium text-primary">Topic title</label>
      <input id="topic-title" name="title" required maxLength={120} placeholder="Topic title" className="h-10 w-full min-w-0 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <label htmlFor="topic-description" className="text-sm font-medium text-primary">Topic description (optional)</label>
      <textarea id="topic-description" name="description" maxLength={500} rows={2} placeholder="Optional description" className="w-full min-w-0 rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-10 w-fit rounded-md border border-accent/40 px-4 text-xs font-semibold text-highlight disabled:opacity-60">{pending ? "Saving..." : "Add topic"}</button>
    </form>
  );
}
