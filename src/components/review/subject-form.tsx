"use client";

import { useActionState } from "react";
import { createSubject, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function SubjectForm() {
  const [state, action, pending] = useActionState(createSubject, undefined as WorkspaceActionState);
  return (
    <form action={action} className="grid gap-4 rounded-lg border border-border bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div><label htmlFor="name" className="mb-2 block text-sm font-medium text-primary">Subject name</label><input id="name" name="name" required maxLength={80} placeholder="e.g. Criminal Law" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary outline-none focus:border-accent" /></div>
        <div><label htmlFor="color" className="mb-2 block text-sm font-medium text-primary">Color</label><input id="color" name="color" type="color" defaultValue="#8B5CF6" className="h-11 w-full rounded-md border border-border bg-background/60 p-1" /></div>
      </div>
      <div><label htmlFor="description" className="mb-2 block text-sm font-medium text-primary">Description <span className="text-secondary">(optional)</span></label><textarea id="description" name="description" maxLength={500} rows={3} className="w-full resize-y rounded-md border border-border bg-background/60 px-3 py-2 text-primary outline-none focus:border-accent" /></div>
      {state?.error ? <p role="status" className="text-sm text-highlight">{state.error}</p> : null}
      {state?.fieldErrors ? <p role="alert" className="text-sm text-error">Check the subject fields.</p> : null}
      <button type="submit" disabled={pending} className="h-11 w-fit rounded-md bg-accent px-5 text-sm font-semibold text-primary hover:bg-hover disabled:opacity-60">{pending ? "Creating..." : "Create subject"}</button>
    </form>
  );
}
