import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ReviewStudioForm } from "@/components/review/review-studio-form";
import { DraftCardEditor } from "@/components/review/draft-card-editor";
import { loadTosOverview } from "@/lib/tos/overview";
import { loadLearningCatalog } from "@/lib/learning/catalog";

export default function ReviewPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading Review Studio...</p></main>}><ReviewContent /></Suspense>;
}

async function ReviewContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const trusted = createTrustedServerClient();
  const { data: academicRole } = trusted ? await trusted.from("learning_content_reviewers").select("scope").eq("user_id", user.id).maybeSingle() : { data: null };
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const { data: subjects } = await supabase.from("subjects").select("id,name").eq("owner_id", user.id).eq("archived", false).order("name");
  const { data: materials } = await supabase.from("materials").select("id,title").eq("owner_id", user.id).order("title");
  const { data: sections } = await supabase.from("material_sections").select("id,title,material_id").eq("owner_id", user.id).order("sort_order");
  const { data: topics } = await supabase.from("topics").select("id,title").eq("owner_id", user.id).order("sort_order");
  const { data: sessions } = await supabase.from("review_sessions").select("id,title,status,format,objective_count,essay_count,difficulty,personal_notes,updated_at").eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(10);
  const { data: jobs } = await supabase.from("ai_generation_jobs").select("id,review_session_id,status,completed_at").eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(10);
  const tosOverview = await loadTosOverview(supabase, user.id);
  const learningCatalog = await loadLearningCatalog(supabase, user.id);
  const { data: bloomLevels } = await supabase
    .from("bloom_cognitive_levels")
    .select("id,level_code,level_name,level_order")
    .order("level_order");
  const { data: approvedSmartNotes } = await supabase.from("smart_notes").select("id,title,approved_text").eq("owner_id", user.id).eq("status", "approved").order("updated_at", { ascending: false });
  const builtInAreas = learningCatalog.areas.map((area) => ({ id: area.id, title: area.title, subjectId: area.blueprint_subject_id }));
  const builtInModules = learningCatalog.modules.map((module) => ({ id: module.id, title: module.title, coverageAreaId: module.coverage_area_id }));

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><div className="mx-auto max-w-295"><div className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Review Studio</p><h1 className="mt-2 text-3xl font-semibold text-primary">Create a review session</h1><p className="mt-2 text-sm text-secondary">Configure source-grounded practice content. AI providers remain disabled until verified free-only setup is complete.</p>{academicRole && <Link href="/lesson-review" className="mt-3 inline-flex rounded-md border border-border px-3 py-2 text-sm text-highlight hover:bg-card">Open Lesson Academic Review</Link>}</div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]"><ReviewStudioForm subjects={subjects ?? []} materials={materials ?? []} sections={sections ?? []} topics={topics ?? []} tosOverview={tosOverview.available ? tosOverview : null} builtInLessons={learningCatalog.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, moduleId: lesson.module_id }))} builtInAreas={builtInAreas} builtInModules={builtInModules} approvedSmartNotes={(approvedSmartNotes ?? []).map((note) => ({ id: note.id, title: note.title }))} bloomLevels={(bloomLevels ?? []).map((level) => ({ id: level.id, code: level.level_code, name: level.level_name }))} /><aside className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold text-primary">Saved drafts</h2>{sessions?.length ? <div className="mt-4 space-y-2">{sessions.map((session) => <article key={session.id} className="rounded-md border border-border p-3"><p className="text-sm font-medium text-primary">{session.title}</p><p className="mt-1 text-xs text-secondary">{session.format} • {session.difficulty} • {jobs?.find((job) => job.review_session_id === session.id)?.status ?? session.status}</p><a href={`/review/${session.id}`} className="mt-3 inline-flex h-8 items-center rounded-md border border-border px-2 text-[11px] text-secondary hover:text-primary">Open review</a><DraftCardEditor draft={{ id: session.id, title: session.title, personal_notes: session.personal_notes }} /></article>)}</div> : <p className="mt-4 text-sm text-secondary">No saved configurations.</p>}</aside></div>
      </div></main>
    </AppShell>
  );
}
