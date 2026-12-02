"use client";

import { useActionState, useState } from "react";
import { updateSubject, archiveSubject, deleteSubject, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function SubjectCardEditor({ subject }: { subject: { id: string; name: string; description: string | null; color: string | null } }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateSubject.bind(null, subject.id), undefined as WorkspaceActionState);

  if (!editing) {
    return (
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={() => setEditing(true)} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-secondary hover:text-primary">Edit</button>
        <form action={archiveSubject.bind(null, subject.id)}><button type="submit" className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-secondary hover:text-primary">Archive</button></form>
        <form action={deleteSubject.bind(null, subject.id)}><button type="submit" className="h-9 rounded-md border border-error/30 px-3 text-xs font-semibold text-error hover:bg-error/10">Delete</button></form>
      </div>
    );
  }

  return (
    <form action={action} className="mt-4 grid gap-2 border-t border-border/70 pt-4">
      <input name="name" defaultValue={subject.name} required maxLength={80} className="h-10 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <textarea name="description" defaultValue={subject.description || ""} maxLength={500} rows={2} className="rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      <div className="flex items-center gap-2"><input name="color" type="color" defaultValue={subject.color || "#8B5CF6"} className="h-10 w-12 rounded border border-border bg-background/60 p-1" /><button type="submit" disabled={pending} className="h-9 rounded-md bg-accent px-3 text-xs font-semibold text-primary">{pending ? "Saving..." : "Save"}</button><button type="button" onClick={() => setEditing(false)} className="h-9 rounded-md border border-border px-3 text-xs text-secondary">Cancel</button></div>
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
    </form>
  );
}
