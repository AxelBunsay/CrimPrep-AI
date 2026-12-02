import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BarChart3, BookOpen, BrainCircuit, CalendarDays, CircleUserRound, ClipboardCheck, Flashlight, Settings } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { ProfileForm } from "@/components/dashboard/profile-form";

const overview = [
  { label: "Review Progress", value: "Not started", detail: "Progress tracking is coming soon" },
  { label: "Subjects", value: "None yet", detail: "Subject setup is coming soon" },
  { label: "Practice Questions", value: "0", detail: "Practice quizzes are coming soon" },
  { label: "Mock Examinations", value: "0", detail: "Mock exams are coming soon" },
];

const modules = [
  { label: "Subjects", icon: BookOpen },
  { label: "Practice Quizzes", icon: ClipboardCheck },
  { label: "Mock Exams", icon: BarChart3 },
  { label: "Flashcards", icon: Flashlight },
  { label: "Mistake Review", icon: BrainCircuit },
  { label: "AI Tutor", icon: CircleUserRound },
  { label: "Study Planner", icon: CalendarDays },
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

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-border pb-5">
          <Link href="/" className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md border border-accent/30 bg-accent/10 text-highlight"><BookOpen size={20} /></span><span className="font-semibold tracking-[0.12em] text-primary">CRIMPREP AI</span></Link>
          <div className="flex items-center gap-3"><Link href="#profile" className="grid size-10 place-items-center rounded-md border border-border text-secondary hover:text-primary" aria-label="Profile settings"><Settings size={18} /></Link><LogoutButton /></div>
        </header>

        <div className="grid gap-6 py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <nav className="sticky top-8 space-y-1" aria-label="Learning navigation">
              {modules.map((module) => {
                const Icon = module.icon;
                return <div key={module.label} className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-secondary"><Icon size={17} /><span>{module.label}</span><span className="ml-auto text-[10px] uppercase text-secondary/70">Soon</span></div>;
              })}
              <Link href="#profile" className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-primary hover:bg-card"><Settings size={17} />Account Settings</Link>
            </nav>
          </aside>

          <div className="min-w-0">
            <div className="mb-7"><p className="text-sm font-medium text-highlight">Student overview</p><h1 className="mt-2 text-3xl font-semibold text-primary sm:text-4xl">Welcome, {fullName}</h1></div>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Review overview">
              {overview.map((card) => <article key={card.label} className="glass-card min-h-36 p-5"><p className="text-sm text-secondary">{card.label}</p><p className="mt-5 text-xl font-semibold text-primary">{card.value}</p><p className="mt-2 text-xs leading-5 text-secondary">{card.detail}</p></article>)}
            </section>

            <section id="profile" className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
              <article className="glass-card p-5 sm:p-6"><div className="mb-6"><h2 className="text-lg font-semibold text-primary">Account profile</h2><p className="mt-1 text-sm text-secondary">Update the information visible on this account.</p></div><ProfileForm fullName={fullName} avatarUrl={profile?.avatar_url || ""} /></article>
              <article className="glass-card p-5"><p className="text-sm text-secondary">Signed-in email</p><p className="mt-2 break-all text-sm font-medium text-primary">{user.email}</p><p className="mt-5 text-xs leading-5 text-secondary">Your review data and account settings are private to this user.</p></article>
            </section>

            <nav className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden" aria-label="Learning navigation mobile">{modules.map((module) => <div key={module.label} className="glass-card p-3 text-xs text-secondary">{module.label}<span className="mt-1 block text-[10px] text-secondary/70">Coming soon</span></div>)}</nav>
          </div>
        </div>
      </div>
    </main>
  );
}
