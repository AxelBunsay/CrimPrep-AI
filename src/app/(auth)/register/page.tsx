import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getSupabaseConfig } from "@/lib/supabase/config";

export default function RegisterPage() {
  const configured = Boolean(getSupabaseConfig());
  return (
    <AuthShell title="Create your account" subtitle="Start organizing your criminology review in one secure workspace.">
      {!configured ? <p role="alert" className="mb-5 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">Registration is temporarily unavailable because Supabase configuration is incomplete.</p> : null}
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-secondary">Already have an account? <Link className="font-semibold text-highlight hover:text-primary" href="/login">Sign in</Link></p>
    </AuthShell>
  );
}
