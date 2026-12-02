import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RecoveryForm } from "@/components/auth/recovery-form";
import { getSupabaseConfig } from "@/lib/supabase/config";

export default function ForgotPasswordPage() {
  const configured = Boolean(getSupabaseConfig());
  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we’ll send a secure recovery link.">
      {!configured ? <p role="alert" className="mb-5 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">Password recovery is temporarily unavailable because Supabase configuration is incomplete.</p> : null}
      <RecoveryForm />
      <p className="mt-6 text-center text-sm text-secondary"><Link className="font-semibold text-highlight" href="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}
