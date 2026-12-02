"use client";

import { useActionState } from "react";
import { requestPasswordReset, type AuthActionState } from "@/app/actions/auth";

export function RecoveryForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined as AuthActionState);
  return (
    <form action={action} className="space-y-5">
      <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-primary">Email address</label><input id="email" name="email" type="email" autoComplete="email" required className="h-12 w-full rounded-md border border-border bg-card/70 px-4 text-primary outline-none focus:border-accent" />{state?.fieldErrors?.email?.map((message) => <p key={message} className="mt-2 text-sm text-error">{message}</p>)}</div>
      {state?.error ? <p role="status" className="rounded-md border border-accent/30 bg-accent/10 p-3 text-sm text-highlight">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-md bg-accent text-sm font-semibold text-primary transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Sending..." : "Send recovery link"}</button>
    </form>
  );
}
