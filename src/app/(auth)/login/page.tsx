import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage({ searchParams }: { searchParams: Promise<{ registered?: string; auth_error?: string }> }) {
  return (
    <Suspense fallback={<AuthShell title="Welcome back" subtitle="Sign in to continue your review."><LoginForm /></AuthShell>}>
      <LoginSearchPage searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginSearchPage({ searchParams }: { searchParams: Promise<{ registered?: string; auth_error?: string }> }) {
  const params = await searchParams;
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue your review.">
      {params.registered === "verify-email" ? <p role="status" className="mb-5 rounded-md border border-success/30 bg-success/10 p-3 text-sm text-success">Check your email to verify your account.</p> : null}
      {params.auth_error === "configuration" ? <p role="alert" className="mb-5 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">Authentication is temporarily unavailable because Supabase configuration is incomplete.</p> : null}
      {params.auth_error && params.auth_error !== "configuration" ? <p role="alert" className="mb-5 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">The authentication link is invalid or expired.</p> : null}
      <LoginForm />
      <div className="mt-6 flex items-center justify-between text-sm"><Link className="text-highlight hover:text-primary" href="/forgot-password">Forgot password?</Link><Link className="font-semibold text-highlight hover:text-primary" href="/register">Create account</Link></div>
    </AuthShell>
  );
}
