import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FileText, Upload } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { MaterialForm } from "@/components/review/material-form";
import { deleteMaterial } from "@/app/actions/review-workspace";
import { ChapterForm } from "@/components/review/chapter-form";
import { MaterialCardEditor } from "@/components/review/material-card-editor";
import { processMaterial } from "@/app/actions/review-workspace";

export default function LibraryPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading review library...</p></main>}><LibraryContent /></Suspense>;
}

async function LibraryContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const { data: subjects } = await supabase.from("subjects").select("id,name").eq("owner_id", user.id).eq("archived", false).order("name");
  const { data: materials } = await supabase.from("materials").select("id,title,description,personal_notes,material_type,processing_status,storage_path,file_name,file_size_bytes,subject_id,subjects(name)").eq("owner_id", user.id).order("created_at", { ascending: false });
  const { data: topics } = await supabase.from("topics").select("id,title").eq("owner_id", user.id).order("title");

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><div className="mx-auto max-w-295"><div className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Review library</p><h1 className="mt-2 text-3xl font-semibold text-primary">Books and materials</h1><p className="mt-2 text-sm text-secondary">Add private PDFs or personal notes for future review sessions.</p></div>
      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]"><div><MaterialForm subjects={subjects ?? []} /><ChapterForm materials={materials?.map((material) => ({ id: material.id, title: material.title })) ?? []} topics={topics ?? []} /></div><section><div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold text-primary">Materials</h2><span className="text-xs text-secondary">{materials?.length ?? 0} saved</span></div>{materials?.length ? <div className="grid gap-3 sm:grid-cols-2">{materials.map((material) => <article key={material.id} className="rounded-lg border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><span className="grid size-10 place-items-center rounded-lg bg-violet-500/10 text-highlight"><FileText size={18} /></span><span className="rounded-md border border-border px-2 py-1 text-[10px] uppercase text-secondary">{material.processing_status}</span></div><h3 className="mt-4 text-sm font-semibold text-primary">{material.title}</h3><p className="mt-1 text-xs text-secondary">{material.description || "No description"}</p><p className="mt-3 text-[11px] uppercase tracking-[0.12em] text-highlight">{material.file_name || "Personal notes"}</p><div className="mt-4 flex flex-wrap gap-2"><MaterialCardEditor material={{ id: material.id, title: material.title, description: material.description, subject_id: material.subject_id, material_type: material.material_type as "pdf" | "text", personal_notes: material.personal_notes }} subjects={subjects ?? []} />{material.material_type === "pdf" && material.processing_status !== "processing" ? <form action={processMaterial.bind(null, material.id)}><button type="submit" className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-secondary hover:text-primary">{material.processing_status === "ready" ? "Reprocess PDF" : "Process PDF"}</button></form> : null}<form action={deleteMaterial.bind(null, material.id)}><button type="submit" className="h-9 rounded-md border border-error/30 px-3 text-xs font-semibold text-error hover:bg-error/10">Delete</button></form></div></article>)}</div> : <div className="grid min-h-64 place-items-center rounded-lg border border-dashed border-border bg-card/40 text-center"><div><Upload className="mx-auto text-secondary" size={24} /><p className="mt-3 text-sm font-medium text-primary">No materials yet</p><p className="mt-1 text-xs text-secondary">PDF and personal text materials stay private.</p></div></div>}</section></div>
      </div></main>
    </AppShell>
  );
}
