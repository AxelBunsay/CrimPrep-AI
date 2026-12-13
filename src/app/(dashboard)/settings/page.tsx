import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { UserRound } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { LogoutButton } from "@/components/dashboard/logout-button";

export default function SettingsPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading account settings...</p></main>}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-215">
          <div className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Account</p><h1 className="mt-2 text-3xl font-semibold text-primary">Settings</h1><p className="mt-2 text-sm text-secondary">Manage your profile information.</p></div>
          <section className="rounded-lg border border-border bg-card p-5 sm:p-7">
            <div className="mb-6 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-violet-500/10 text-highlight"><UserRound size={19} /></span><div><h2 className="text-base font-semibold text-primary">Profile information</h2><p className="text-xs text-secondary">Visible only within your account</p></div></div>
            <ProfileForm fullName={fullName} avatarUrl={profile?.avatar_url || ""} />
          </section>
          <section className="mt-8 rounded-lg border border-border bg-card p-5 sm:p-7" aria-labelledby="session-heading">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><h2 id="session-heading" className="text-base font-semibold text-primary">Session</h2><p className="mt-1 text-sm text-secondary">Sign out of your CrimPrep AI account on this device.</p></div>
              <LogoutButton />
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
