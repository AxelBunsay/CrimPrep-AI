"use client";

import { useActionState } from "react";
import { updatePassword, type AuthActionState } from "@/app/actions/auth";
import { PasswordField } from "./password-field";

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined as AuthActionState);
  return (
    <form action={action} className="space-y-5">
      <PasswordField name="password" label="New password" autoComplete="new-password" />
      {state?.fieldErrors?.password?.map((message) => <p key={message} className="text-sm text-error">{message}</p>)}
      <PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
      {state?.fieldErrors?.confirmPassword?.map((message) => <p key={message} className="text-sm text-error">{message}</p>)}
      {state?.error ? <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-md bg-accent text-sm font-semibold text-primary transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Updating..." : "Update password"}</button>
    </form>
  );
}
