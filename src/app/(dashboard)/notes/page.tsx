import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { SmartNotesWorkspace } from "@/components/notes/smart-notes-workspace";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

export default function SmartNotesPage() {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading Smart Notes...</p></main>}><SmartNotesContent /></Suspense>;
}

async function SmartNotesContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const [{ data: notes }, { data: subjects }] = await Promise.all([
    supabase.from("smart_notes").select("id,title,status,manual_text,raw_transcription,approved_text,enhanced_text,uncertain_terms,updated_at").eq("owner_id", user.id).neq("status", "deleted").order("updated_at", { ascending: false }),
    supabase.from("subjects").select("id,name").eq("owner_id", user.id).eq("archived", false).order("name"),
  ]);
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return <AppShell fullName={fullName} email={user.email}><SmartNotesWorkspace notes={notes ?? []} subjects={subjects ?? []} /></AppShell>;
}
