"use client";

import { useActionState, useState } from "react";
import { deleteReviewDraft, updateReviewDraft, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function DraftCardEditor({ draft }: { draft: { id: string; title: string; personal_notes: string | null } }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateReviewDraft.bind(null, draft.id), undefined as WorkspaceActionState);

  if (!editing) {
    return (
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setEditing(true)} className="h-8 rounded-md border border-border px-2 text-[11px] text-secondary">Resume</button>
        <form action={deleteReviewDraft.bind(null, draft.id)}><button type="submit" className="h-8 rounded-md border border-error/30 px-2 text-[11px] text-error">Delete</button></form>
      </div>
    );
  }

  return (
    <form action={action} className="mt-3 grid gap-2 border-t border-border/70 pt-3">
      <input name="title" defaultValue={draft.title} required maxLength={120} className="h-9 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <textarea name="personalNotes" defaultValue={draft.personal_notes || ""} maxLength={5000} rows={3} className="rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      <div className="flex gap-2"><button type="submit" disabled={pending} className="h-8 rounded-md bg-accent px-2 text-[11px] font-semibold text-primary">{pending ? "Saving..." : "Save"}</button><button type="button" onClick={() => setEditing(false)} className="h-8 rounded-md border border-border px-2 text-[11px] text-secondary">Cancel</button></div>
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
    </form>
  );
}
