"use client";

import { useActionState } from "react";
import { register, type AuthActionState } from "@/app/actions/auth";
import { PasswordField } from "./password-field";

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, undefined as AuthActionState);
  return (
    <form action={action} className="space-y-5">
      <div><label htmlFor="fullName" className="mb-2 block text-sm font-medium text-primary">Full name</label><input id="fullName" name="fullName" autoComplete="name" required className="h-12 w-full rounded-md border border-border bg-card/70 px-4 text-primary outline-none focus:border-accent" />{state?.fieldErrors?.fullName?.map((message) => <p key={message} className="mt-2 text-sm text-error">{message}</p>)}</div>
      <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-primary">Email address</label><input id="email" name="email" type="email" autoComplete="email" required className="h-12 w-full rounded-md border border-border bg-card/70 px-4 text-primary outline-none focus:border-accent" />{state?.fieldErrors?.email?.map((message) => <p key={message} className="mt-2 text-sm text-error">{message}</p>)}</div>
      <PasswordField name="password" label="Password" autoComplete="new-password" />
      {state?.fieldErrors?.password?.map((message) => <p key={message} className="text-sm text-error">{message}</p>)}
      <PasswordField name="confirmPassword" label="Confirm password" autoComplete="new-password" />
      {state?.fieldErrors?.confirmPassword?.map((message) => <p key={message} className="text-sm text-error">{message}</p>)}
      {state?.error ? <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-md bg-accent text-sm font-semibold text-primary transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Creating account..." : "Create account"}</button>
    </form>
  );
}
