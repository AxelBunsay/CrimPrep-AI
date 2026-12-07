import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { FlashcardWorkspace } from "@/components/flashcards/flashcard-workspace";

export default function FlashcardsPage({searchParams}:{searchParams:Promise<{deck?:string}>}) {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading flashcards...</p></main>}><FlashcardsContent searchParams={searchParams}/></Suspense>;
}

async function FlashcardsContent({searchParams}:{searchParams:Promise<{deck?:string}>}) {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const { data: decks } = await supabase.from("flashcard_decks").select("id,title,source_type,created_at").eq("owner_id",user.id).order("updated_at",{ascending:false});
  const deckIds = (decks ?? []).map((deck) => deck.id);
  const { data: cards } = deckIds.length
    ? await supabase.from("flashcards").select("id,deck_id,front,back,source_type,due_at,last_outcome,interval_index").eq("owner_id",user.id).in("deck_id",deckIds).order("due_at")
    : { data: [] };
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const [{data:lessons},{data:approvedNotes}] = await Promise.all([
    supabase.from("learning_lessons").select("id,title").eq("status","published").eq("verification_status","verified").order("title"),
    supabase.from("smart_notes").select("id,title").eq("owner_id",user.id).eq("status","approved").order("updated_at",{ascending:false}),
  ]);
  const selected=(await searchParams).deck;const selectedDeckId=decks?.some(d=>d.id===selected)?selected:undefined;
  return <AppShell fullName={fullName} email={user.email}><FlashcardWorkspace key={selectedDeckId??"default"} initialDeckId={selectedDeckId} decks={decks ?? []} cards={cards ?? []} lessons={lessons ?? []} approvedNotes={approvedNotes ?? []} /></AppShell>;
}
