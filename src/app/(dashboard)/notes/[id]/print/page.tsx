import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "@/components/notes/print-button";

export default function SmartNotePrintPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center"><p>Loading print view...</p></main>}><SmartNotePrintContent params={params} /></Suspense>;
}

async function SmartNotePrintContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: note } = await supabase.from("smart_notes").select("title,approved_text,manual_text,raw_transcription,enhanced_text").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!note) redirect("/notes");
  const text = note.approved_text || note.manual_text || note.raw_transcription || "";
  return <main className="mx-auto max-w-3xl px-8 py-10 text-slate-950"><article><h1 className="text-2xl font-bold">{note.title}</h1><div className="mt-6 whitespace-pre-wrap break-words text-sm leading-7">{text}</div>{note.enhanced_text ? <section className="mt-10 border-t pt-6"><h2 className="text-lg font-bold">AI-enhanced content</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{note.enhanced_text}</p></section> : null}</article><PrintButton /></main>;
}
