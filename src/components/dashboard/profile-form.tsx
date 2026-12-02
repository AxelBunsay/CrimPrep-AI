"use client";

import { useActionState } from "react";
import { updateProfile, type AuthActionState } from "@/app/actions/auth";

export function ProfileForm({ fullName, avatarUrl }: { fullName: string; avatarUrl: string }) {
  const [state, action, pending] = useActionState(updateProfile, undefined as AuthActionState);
  return (
    <form action={action} className="grid gap-5">
      <div>
        <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-primary">Full name</label>
        <input id="fullName" name="fullName" defaultValue={fullName} required maxLength={80} className="h-12 w-full rounded-md border border-border bg-card/70 px-4 text-primary outline-none focus:border-accent" />
        {state?.fieldErrors?.fullName?.map((message) => <p key={message} className="mt-2 text-sm text-error">{message}</p>)}
      </div>
      <div>
        <label htmlFor="avatarUrl" className="mb-2 block text-sm font-medium text-primary">Avatar URL <span className="text-secondary">(optional)</span></label>
        <input id="avatarUrl" name="avatarUrl" type="url" defaultValue={avatarUrl} placeholder="https://..." className="h-12 w-full rounded-md border border-border bg-card/70 px-4 text-primary outline-none focus:border-accent" />
        {state?.fieldErrors?.avatarUrl?.map((message) => <p key={message} className="mt-2 text-sm text-error">{message}</p>)}
      </div>
      {state?.error ? <p role="status" className="rounded-md border border-accent/30 bg-accent/10 p-3 text-sm text-highlight">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-11 w-fit rounded-md bg-accent px-5 text-sm font-semibold text-primary hover:bg-hover disabled:opacity-60">{pending ? "Saving..." : "Save profile"}</button>
    </form>
  );
}
