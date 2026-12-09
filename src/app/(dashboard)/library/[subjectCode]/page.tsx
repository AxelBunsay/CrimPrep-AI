import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { loadLearningCatalog } from "@/lib/learning/catalog";

export default function SubjectLibraryPage({ params }: { params: Promise<{ subjectCode: string }> }) {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading review library...</p></main>}><SubjectLibraryContent params={params} /></Suspense>;
}

async function SubjectLibraryContent({ params }: { params: Promise<{ subjectCode: string }> }) {
  await connection();
  const { subjectCode } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const catalog = await loadLearningCatalog(supabase, user.id);
  const subject = catalog.subjects.find((row) => row.subject_code === subjectCode);
  if (!subject) redirect("/subjects");
  const areas = catalog.areas.filter((area) => area.blueprint_subject_id === subject.id);
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-295">
          <Link href="/subjects" className="text-sm font-semibold text-highlight underline underline-offset-4">Back to subjects</Link>
          <header className="mt-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Official subject</p><h1 className="mt-2 text-3xl font-semibold text-primary">{subject.official_name}</h1><p className="mt-2 text-sm text-secondary">Official weight: {subject.weight_percentage}% · {areas.length} coverage areas</p></header>
          <div className="mt-7 grid gap-4 md:grid-cols-2">
            {areas.map((area) => {
              const modules = catalog.modules.filter((module) => module.coverage_area_id === area.id);
              const moduleIds = new Set(modules.map((module) => module.id));
              const lessons = catalog.lessons.filter((lesson) => moduleIds.has(lesson.module_id));
              const completed = lessons.filter((lesson) => catalog.progress.some((row) => row.lesson_id === lesson.id && row.completed)).length;
              return (
                <article key={area.id} className="rounded-lg border border-border bg-card p-5">
                  <p className="text-xs font-semibold text-highlight">Coverage {area.sort_order}</p>
                  <h2 className="mt-2 text-lg font-semibold text-primary">{area.title}</h2>
                  <p className="mt-2 min-h-10 text-sm leading-5 text-secondary">{area.description}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-4 text-xs text-secondary"><span>{modules.length} modules · {lessons.length} published lessons</span><span>{completed}/{lessons.length} complete</span></div>
                  {lessons[0] ? <Link href={`/library/${subjectCode}/${area.slug}/${lessons[0].slug}`} className="mt-4 inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-semibold text-primary">Study coverage</Link> : <span className="mt-4 inline-flex h-10 items-center text-xs text-warning">No published lesson yet</span>}
                </article>
              );
            })}
          </div>
        </div>
      </main>
    </AppShell>
  );
}
