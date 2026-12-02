"use client";

import { useActionState, useState } from "react";
import { updateMaterial, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function MaterialCardEditor({ material, subjects }: {
  material: { id: string; title: string; description: string | null; subject_id: string; material_type: "pdf" | "text"; personal_notes: string | null };
  subjects: Array<{ id: string; name: string }>;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateMaterial.bind(null, material.id), undefined as WorkspaceActionState);

  if (!editing) return <button type="button" onClick={() => setEditing(true)} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-secondary hover:text-primary">Edit</button>;

  return (
    <form action={action} className="mt-3 grid gap-2 border-t border-border/70 pt-3">
      <input type="hidden" name="materialType" value={material.material_type} />
      <select name="subjectId" defaultValue={material.subject_id} required className="h-9 rounded-md border border-border bg-background/60 px-3 text-sm text-primary">
        {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
      </select>
      <input name="title" defaultValue={material.title} required maxLength={120} className="h-9 rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
      <textarea name="description" defaultValue={material.description || ""} maxLength={1000} rows={2} className="rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      <textarea name="personalNotes" defaultValue={material.personal_notes || ""} maxLength={10000} rows={4} className="rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
      <div className="flex gap-2"><button type="submit" disabled={pending} className="h-9 rounded-md bg-accent px-3 text-xs font-semibold text-primary">{pending ? "Saving..." : "Save"}</button><button type="button" onClick={() => setEditing(false)} className="h-9 rounded-md border border-border px-3 text-xs text-secondary">Cancel</button></div>
      {state?.error ? <p role="status" className="text-xs text-highlight">{state.error}</p> : null}
    </form>
  );
}
