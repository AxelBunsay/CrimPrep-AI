import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Target,
  Trophy,
} from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";

const overview = [
  { label: "Review Accuracy", value: "No data", detail: "Start a practice quiz to calculate accuracy", icon: Target },
  { label: "Questions Answered", value: "0", detail: "No recorded answers", icon: ClipboardCheck },
  { label: "Mock Results", value: "No results", detail: "Mock examinations are coming soon", icon: Trophy },
];

export default function DashboardPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading your dashboard...</p></main>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const { count: subjectCount } = await supabase.from("subjects").select("id", { count: "exact", head: true }).eq("owner_id", user.id);

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-295">
          <div className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Student workspace</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-primary break-words sm:text-4xl">Good to see you, {fullName}</h1>
            <p className="mt-2 text-sm text-secondary">Your review overview is ready for upcoming study activity.</p>
          </div>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12" aria-label="Dashboard overview">
            <article className="study-companion relative min-h-62.5 overflow-hidden rounded-lg border border-violet-400/20 p-6 md:col-span-2 xl:col-span-8">
              <div className="relative z-10 max-w-md">
                <div className="mb-5 flex items-center gap-2"><span className="grid size-9 place-items-center rounded-lg bg-violet-400/15 text-highlight"><BrainCircuit size={18} /></span><span className="text-xs font-semibold uppercase tracking-[0.14em] text-highlight">AI Study Companion</span></div>
                <h2 className="text-2xl font-semibold text-primary sm:text-3xl">A steadier way to prepare.</h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-secondary">Personalized study guidance will appear here when review activity and AI providers are available.</p>
                <Link href="/review" className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-primary hover:bg-hover">Start Review <ArrowUpRight size={15} /></Link>
              </div>
              <div className="companion-orbit absolute right-0 -top-20 size-72 rounded-full border border-violet-300/15 sm:-right-16" aria-hidden="true"><div className="absolute inset-12 rounded-full border border-violet-300/20" /><div className="absolute inset-24 rounded-full bg-violet-400/20 blur-xl" /></div>
            </article>

            <article className="relative min-h-62.5 rounded-lg border border-border bg-card p-5 xl:col-span-4">
              <div className="flex items-center justify-between"><p className="text-sm font-semibold text-primary">Study activity</p><span className="text-xs text-secondary">This week</span></div>
              <div className="mt-10 grid min-h-32 place-items-center rounded-md border border-dashed border-border/80 bg-background/30 text-center"><div><GraduationCap className="mx-auto text-secondary" size={22} /><p className="mt-3 text-sm font-medium text-primary">No activity recorded</p><p className="mt-1 text-xs text-secondary">Completed sessions will appear here.</p></div></div>
            </article>

            <article className="min-h-40 rounded-lg border border-border bg-card p-5 xl:col-span-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-secondary">Subjects</p><p className="mt-5 text-xl font-semibold text-primary">{subjectCount ?? 0}</p></div><span className="grid size-9 place-items-center rounded-lg bg-violet-500/10 text-highlight"><BookOpen size={17} /></span></div><p className="mt-4 text-xs leading-5 text-secondary">{subjectCount === 1 ? "1 subject saved" : `${subjectCount ?? 0} subjects saved`}</p></article>

            {overview.map((card) => {
              const Icon = card.icon;
              return <article key={card.label} className="min-h-40 rounded-lg border border-border bg-card p-5 xl:col-span-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-secondary">{card.label}</p><p className="mt-5 text-xl font-semibold text-primary">{card.value}</p></div><span className="grid size-9 place-items-center rounded-lg bg-violet-500/10 text-highlight"><Icon size={17} /></span></div><p className="mt-4 text-xs leading-5 text-secondary">{card.detail}</p></article>;
            })}

            <article className="min-h-65 rounded-lg border border-border bg-card p-5 md:col-span-2 xl:col-span-7">
              <div className="flex items-center justify-between"><div><p className="text-sm font-semibold text-primary">Subject performance</p><p className="mt-1 text-xs text-secondary">No subjects or scores available</p></div><span className="rounded-md border border-border px-2.5 py-1 text-[10px] font-semibold uppercase text-secondary">Empty state</span></div>
              <div className="mt-8 grid min-h-40 place-items-center rounded-md border border-dashed border-border/80 text-center"><div><CheckCircle2 className="mx-auto text-secondary" size={24} /><p className="mt-3 text-sm font-medium text-primary">Add a subject to begin</p><p className="mt-1 max-w-xs text-xs text-secondary">Subject-level accuracy and progress will be shown after review activity.</p></div></div>
            </article>

            <article className="min-h-65 rounded-lg border border-border bg-card p-5 xl:col-span-5">
              <p className="text-sm font-semibold text-primary">Upcoming review</p><p className="mt-1 text-xs text-secondary">Your next study tasks will appear here.</p>
              <div className="mt-8 grid min-h-40 place-items-center rounded-md border border-dashed border-border/80 text-center"><div><ClipboardCheck className="mx-auto text-secondary" size={24} /><p className="mt-3 text-sm font-medium text-primary">No study plan</p><p className="mt-1 text-xs text-secondary">Study planning is coming soon.</p></div></div>
            </article>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
