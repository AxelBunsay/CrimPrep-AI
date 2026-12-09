import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BookOpen, FolderOpen } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { SubjectForm } from "@/components/review/subject-form";
import { TopicForm } from "@/components/review/topic-form";
import { SubjectCardEditor } from "@/components/review/subject-card-editor";
import { deleteSubject } from "@/app/actions/review-workspace";
import { loadLearningCatalog } from "@/lib/learning/catalog";

export default function SubjectsPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading subjects...</p></main>}><SubjectsContent /></Suspense>;
}

async function SubjectsContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const { data: subjects } = await supabase.from("subjects").select("id,name,description,color,archived,created_at").eq("owner_id", user.id).order("name");
  const active = subjects?.filter((subject) => !subject.archived) ?? [];
  const { data: materialCounts } = await supabase.from("materials").select("subject_id").eq("owner_id", user.id);
  const { data: topicCounts } = await supabase.from("topics").select("subject_id").eq("owner_id", user.id);
  const archived = subjects?.filter((subject) => subject.archived) ?? [];
  const learningCatalog = await loadLearningCatalog(supabase, user.id);

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><div className="mx-auto max-w-295">
        <div className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Review workspace</p><h1 className="mt-2 text-3xl font-semibold text-primary">Subjects</h1><p className="mt-2 text-sm text-secondary">Study the official PRC curriculum or organize your own subjects and uploaded materials.</p></div>
        {learningCatalog.available ? <section className="mb-8" aria-labelledby="official-subjects-heading"><div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-highlight">Digital review library</p><h2 id="official-subjects-heading" className="mt-1 text-base font-semibold text-primary">Official examination subjects</h2></div><span className="text-xs text-secondary">Read lessons without uploads</span></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{learningCatalog.subjects.map((subject) => {const areas = learningCatalog.areas.filter((area) => area.blueprint_subject_id === subject.id);const areaIds = new Set(areas.map((area) => area.id));const modules = learningCatalog.modules.filter((module) => areaIds.has(module.coverage_area_id));const moduleIds = new Set(modules.map((module) => module.id));const lessons = learningCatalog.lessons.filter((lesson) => moduleIds.has(lesson.module_id));const completed = lessons.filter((lesson) => learningCatalog.progress.some((row) => row.lesson_id === lesson.id && row.completed)).length;return <article key={subject.id} className="rounded-lg border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><span className="grid size-10 place-items-center rounded-lg border border-border bg-background/40 text-sm font-bold text-highlight">{subject.subject_code.split("_").map((part: string) => part[0]).join("").slice(0,4).toUpperCase()}</span><span className="text-xs font-semibold text-highlight">{subject.weight_percentage}% weight</span></div><h3 className="mt-5 text-lg font-semibold text-primary">{subject.official_name}</h3><div className="mt-4 grid grid-cols-2 gap-2 border-t border-border/70 pt-4 text-xs text-secondary"><span><strong className="text-primary">{areas.length}</strong> coverage areas</span><span><strong className="text-primary">{modules.length}</strong> modules</span><span><strong className="text-primary">{lessons.length}</strong> published lessons</span><span><strong className="text-primary">{completed}/{lessons.length}</strong> complete</span></div><a href={`/library/${subject.subject_code}`} className="mt-5 inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-semibold text-primary">{completed ? "Continue learning" : "Start studying"}</a></article>;})}</div></section> : null}
        <SubjectForm />
        <TopicForm subjects={subjects?.map((subject) => ({ id: subject.id, name: subject.name })) ?? []} />
        <section className="mt-8"><div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold text-primary">Your subjects</h2><span className="text-xs text-secondary">{active.length} active</span></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{active.length ? active.map((subject) => <article key={subject.id} className="rounded-lg border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><span className="grid size-10 place-items-center rounded-lg border border-border bg-background/40" style={{ color: subject.color || "#C4B5FD" }}><FolderOpen size={18} /></span><span className="text-[10px] font-semibold uppercase text-secondary">Active</span></div><h3 className="mt-5 text-lg font-semibold text-primary">{subject.name}</h3><p className="mt-2 min-h-10 text-sm leading-5 text-secondary">{subject.description || "No description"}</p><div className="mt-5 grid grid-cols-2 gap-2 border-t border-border/70 pt-4 text-xs text-secondary"><span><strong className="text-primary">{materialCounts?.filter((item) => item.subject_id === subject.id).length ?? 0}</strong> materials</span><span><strong className="text-primary">{topicCounts?.filter((item) => item.subject_id === subject.id).length ?? 0}</strong> topics</span></div><SubjectCardEditor subject={{ id: subject.id, name: subject.name, description: subject.description, color: subject.color }} /></article>) : <div className="rounded-lg border border-dashed border-border bg-card/40 p-8 md:col-span-2 xl:col-span-3"><BookOpen className="text-secondary" size={22} /><p className="mt-3 text-sm font-medium text-primary">No subjects yet</p><p className="mt-1 text-xs text-secondary">Create your first subject above.</p></div>}</div></section>
        {archived.length ? <section className="mt-8"><h2 className="mb-4 text-base font-semibold text-primary">Archived</h2><div className="grid gap-3">{archived.map((subject) => <div key={subject.id} className="flex items-center justify-between rounded-lg border border-border bg-card/50 px-4 py-3"><span className="text-sm text-secondary">{subject.name}</span><form action={deleteSubject.bind(null, subject.id)}><button type="submit" className="text-xs text-error">Delete</button></form></div>)}</div></section> : null}
      </div></main>
    </AppShell>
  );
}
