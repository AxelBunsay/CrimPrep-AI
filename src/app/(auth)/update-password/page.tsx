import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={<AuthShell title="Choose a new password" subtitle="Loading secure password update..."><p className="text-sm text-secondary">Checking your recovery session...</p></AuthShell>}>
      <UpdatePasswordContent />
    </Suspense>
  );
}

async function UpdatePasswordContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login?auth_error=invalid_link");

  return (
    <AuthShell title="Choose a new password" subtitle="Update the password for your CrimPrep AI account.">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
