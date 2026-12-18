"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { resolveEligibleLessonSources } from "@/lib/learning/source-eligibility";

const deckIdSchema = z.string().uuid();
const cardIdSchema = z.string().uuid();

export async function createLessonFlashcardDeck(lessonId: string) {
  const parsed = z.string().uuid().safeParse(lessonId);
  if (!parsed.success) return { error:"Invalid lesson." };
  const ctx=await context();
  if(!ctx)return {error:"Sign in before creating flashcards."};
  const {data:lesson}=await ctx.supabase.from("learning_lessons").select("id,title,source_version,status,verification_status,module_id,learning_modules!inner(status)").eq("id",parsed.data).eq("status","published").eq("verification_status","verified").eq("learning_modules.status","published").maybeSingle();
  if(!lesson)return {error:"This lesson is unavailable."};
  const { data: revisions } = await ctx.supabase.from("lesson_revisions").select("id,lesson_id,version,revision_status,content_snapshot").eq("lesson_id",lesson.id).eq("version",lesson.source_version).eq("revision_status","published");
  const resolved = revisions ? resolveEligibleLessonSources([{
    lessonId:lesson.id,moduleId:lesson.module_id,status:lesson.status,verificationStatus:lesson.verification_status,
    moduleStatus:(lesson.learning_modules as unknown as {status:string}).status,sourceVersion:lesson.source_version,
  }],revisions.map((revision)=>({id:revision.id,lessonId:revision.lesson_id,version:revision.version,revisionStatus:revision.revision_status})),[lesson.id]) : null;
  const revision=resolved?.[0]?.revision;
  const snapshot=revisions?.find((row)=>row.id===revision?.id)?.content_snapshot as Record<string,unknown>|undefined;
  const checks=Array.isArray(snapshot?.knowledge_checks)?snapshot.knowledge_checks as Array<Record<string,unknown>>:[];
  if(!revision)return {error:"This lesson is unavailable."};
  const lessonTitle=typeof snapshot?.title==="string"?snapshot.title:lesson.title;
  const {data:deck,error}=await ctx.supabase.from("flashcard_decks").insert({owner_id:ctx.user.id,title:`Lesson: ${lessonTitle}`,source_type:"lesson"}).select("id").single();
  if(error||!deck)return {error:"Could not create the lesson deck."};
  for(const [index,check] of checks.entries()){
    await ctx.supabase.from("flashcards").insert({
      owner_id:ctx.user.id,deck_id:deck.id,
      front:String(check.prompt??`Lesson review prompt ${index+1}`),
      back:typeof check.answer==="string"?check.answer:JSON.stringify(check.answer),
      source_type:"lesson",source_lesson_id:lesson.id,source_lesson_revision_id:revision?.id??null,
      knowledge_check_index:index+1,
    });
  }
  revalidatePath("/flashcards");
  return {success:checks.length?`${checks.length} lesson flashcards created.`:"The lesson has no knowledge checks.",deckId:deck.id};
}

export async function createApprovedNoteFlashcardDeck(noteId: string) {
  const parsed=z.string().uuid().safeParse(noteId);
  if(!parsed.success)return {error:"Invalid Smart Note."};
  const ctx=await context();
  if(!ctx)return {error:"Sign in before creating flashcards."};
  const {data:note}=await ctx.supabase.from("smart_notes").select("id,title,approved_text,status").eq("id",parsed.data).eq("owner_id",ctx.user.id).eq("status","approved").maybeSingle();
  if(!note)return {error:"Only approved Smart Notes can create flashcards."};
  const terms=[...new Set((note.approved_text??"").toLowerCase().match(/[a-z][a-z-]{4,}/g)??[])].slice(0,8);
  const { data: revision } = await ctx.supabase.from("smart_note_revisions").select("id").eq("note_id",note.id).eq("owner_id",ctx.user.id).eq("revision_type","approved").order("version",{ascending:false}).limit(1).maybeSingle();
  const {data:deck,error}=await ctx.supabase.from("flashcard_decks").insert({owner_id:ctx.user.id,title:`Note: ${note.title}`,source_type:"smart_note"}).select("id").single();
  if(error||!deck)return {error:"Could not create the Smart Note deck."};
  for(const term of terms){
    await ctx.supabase.from("flashcards").insert({
      owner_id:ctx.user.id,deck_id:deck.id,
      front:`Explain: ${term}`,
      back:`Review this term from the approved note "${note.title}" and provide a conceptual explanation.`,
      source_type:"smart_note",source_note_id:note.id,source_note_revision_id:revision?.id??null,
    });
  }
  revalidatePath("/flashcards");
  return {success:terms.length?`${terms.length} suggested note flashcards created.`:"No suitable terms were found in the approved note.",deckId:deck.id};
}

async function context() {
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return null;
  return { user, supabase };
}

export async function createFlashcardDeck(title: string, sourceType: "manual" | "lesson" | "smart_note" = "manual") {
  const parsed = z.object({ title: z.string().trim().min(1).max(160), sourceType: z.enum(["manual","lesson","smart_note"]) }).safeParse({ title, sourceType });
  if (!parsed.success) return { error: "Enter a valid deck title." };
  const ctx = await context();
  if (!ctx) return { error: "Sign in before creating flashcards." };
  const { data, error } = await ctx.supabase.from("flashcard_decks").insert({
    owner_id: ctx.user.id,
    title: parsed.data.title,
    source_type: parsed.data.sourceType,
  }).select("id").single();
  if (error || !data) return { error: "Could not create the deck." };
  revalidatePath("/flashcards");
  return { success: "Deck created.", deckId: data.id };
}

export async function createFlashcard(deckId: string, front: string, back: string) {
  const parsedDeck = deckIdSchema.safeParse(deckId);
  const parsed = z.object({ front: z.string().trim().min(1).max(5000), back: z.string().trim().min(1).max(10000) }).safeParse({ front, back });
  if (!parsedDeck.success || !parsed.success) return { error: "Enter both the front and answer." };
  const ctx = await context();
  if (!ctx) return { error: "Sign in before creating flashcards." };
  const { data: deck } = await ctx.supabase.from("flashcard_decks").select("id").eq("id", parsedDeck.data).eq("owner_id", ctx.user.id).maybeSingle();
  if (!deck) return { error: "This deck is unavailable." };
  const { error } = await ctx.supabase.from("flashcards").insert({
    owner_id: ctx.user.id,
    deck_id: parsedDeck.data,
    front: parsed.data.front,
    back: parsed.data.back,
  });
  if (error) return { error: "Could not save the flashcard." };
  revalidatePath("/flashcards");
  return { success: "Flashcard saved." };
}

export async function updateFlashcard(cardId: string, front: string, back: string) {
  const parsedCard = cardIdSchema.safeParse(cardId);
  const parsed = z.object({ front: z.string().trim().min(1).max(5000), back: z.string().trim().min(1).max(10000) }).safeParse({ front, back });
  if (!parsedCard.success || !parsed.success) return { error: "Enter both the front and answer." };
  const ctx = await context();
  if (!ctx) return { error: "Sign in before editing flashcards." };
  const { error } = await ctx.supabase.from("flashcards").update({
    front: parsed.data.front,
    back: parsed.data.back,
    updated_at: new Date().toISOString(),
  }).eq("id", parsedCard.data).eq("owner_id", ctx.user.id);
  if (error) return { error: "Could not update the flashcard." };
  revalidatePath("/flashcards");
  return { success: "Flashcard updated." };
}

export async function deleteFlashcard(cardId: string) {
  const parsed = cardIdSchema.safeParse(cardId);
  if (!parsed.success) return { error: "Invalid flashcard." };
  const ctx = await context();
  if (!ctx) return { error: "Sign in before deleting flashcards." };
  const { error } = await ctx.supabase.from("flashcards").delete().eq("id", parsed.data).eq("owner_id", ctx.user.id);
  if (error) return { error: "Could not delete the flashcard." };
  revalidatePath("/flashcards");
  return { success: "Flashcard deleted." };
}

export async function rateFlashcard(cardId: string, outcome: "again"|"hard"|"good"|"easy") {
  const parsedCard = cardIdSchema.safeParse(cardId);
  const parsedOutcome = z.enum(["again","hard","good","easy"]).safeParse(outcome);
  if (!parsedCard.success || !parsedOutcome.success) return { error: "Invalid recall rating." };
  const ctx = await context();
  if (!ctx) return { error: "Sign in before reviewing flashcards." };
  const { data: card } = await ctx.supabase.from("flashcards").select("id,deck_id,interval_index,lapse_count")
    .eq("id", parsedCard.data).eq("owner_id", ctx.user.id).maybeSingle();
  if (!card) return { error: "This flashcard is unavailable." };
  const intervals = [1,3,7,14,30];
  const nextIndex = parsedOutcome.data === "again"
    ? 0
    : parsedOutcome.data === "hard"
      ? Math.max(0, card.interval_index - 1)
      : parsedOutcome.data === "good"
        ? Math.min(4, card.interval_index + 1)
        : Math.min(4, card.interval_index + 2);
  const dueAt = new Date();
  dueAt.setUTCDate(dueAt.getUTCDate() + intervals[nextIndex]);
  const lapseCountIncrement = parsedOutcome.data === "again";
  const { error: cardError } = await ctx.supabase.from("flashcards").update({
    interval_index: nextIndex,
    due_at: dueAt.toISOString(),
    lapse_count: lapseCountIncrement ? card.lapse_count + 1 : card.lapse_count,
    last_outcome: parsedOutcome.data,
    updated_at: new Date().toISOString(),
  }).eq("id", card.id).eq("owner_id", ctx.user.id);
  if (cardError) return { error: "Could not schedule the flashcard." };
  await ctx.supabase.from("flashcard_review_history").insert({
    owner_id: ctx.user.id,
    card_id: card.id,
    deck_id: card.deck_id,
    outcome: parsedOutcome.data,
    interval_index: nextIndex,
    due_at: dueAt.toISOString(),
  });
  revalidatePath("/flashcards");
  revalidatePath("/analytics");
  revalidatePath("/adaptive");
  return { success: `Scheduled for ${intervals[nextIndex]} day${intervals[nextIndex] === 1 ? "" : "s"}.` };
}
