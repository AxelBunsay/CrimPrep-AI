"use client";

import { useMemo, useState } from "react";
import { createApprovedNoteFlashcardDeck,createFlashcard,createFlashcardDeck,createLessonFlashcardDeck,deleteFlashcard,rateFlashcard,updateFlashcard } from "@/app/actions/flashcards";

type Deck = { id:string;title:string;source_type:string;created_at:string };
type Card = { id:string;deck_id:string;front:string;back:string;source_type:string;due_at:string;last_outcome:string|null;interval_index:number };

export function FlashcardWorkspace({ decks,cards,lessons=[],approvedNotes=[],initialDeckId }: { decks:Deck[]; cards:Card[]; lessons?:Array<{id:string;title:string}>; approvedNotes?:Array<{id:string;title:string}>;initialDeckId?:string }) {
  const [selectedDeckId,setSelectedDeckId]=useState(initialDeckId ?? decks[0]?.id ?? "");
  const [deckTitle,setDeckTitle]=useState("");
  const [front,setFront]=useState("");
  const [back,setBack]=useState("");
  const [revealed,setRevealed]=useState(false);
  const [index,setIndex]=useState(0);
  const [query,setQuery]=useState("");
  const [message,setMessage]=useState("");
  const [creatingDeck,setCreatingDeck]=useState(false);
  const [editing,setEditing]=useState(false);
  const [editFront,setEditFront]=useState("");
  const [editBack,setEditBack]=useState("");
  const deckCards=useMemo(()=>cards.filter((card)=>card.deck_id===selectedDeckId).filter((card)=>`${card.front} ${card.back}`.toLowerCase().includes(query.toLowerCase())),[cards,selectedDeckId,query]);
  const current=deckCards[index] ?? deckCards[0];

  async function makeDeck() {
    if(creatingDeck)return;
    setCreatingDeck(true);
    try {
      const result=await createFlashcardDeck(deckTitle);
      setMessage(result.error ?? result.success ?? "");
      if(result.deckId) setSelectedDeckId(result.deckId);
    } catch {setMessage("Could not create the deck. Please try again.");}
    finally {setCreatingDeck(false);}
  }
  async function makeCard() {
    if(!selectedDeckId) return setMessage("Create or select a deck.");
    const result=await createFlashcard(selectedDeckId,front,back);
    setMessage(result.error ?? result.success ?? "");
  }

  return <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
    <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Active recall</p><h1 className="mt-2 text-3xl font-semibold text-primary">Flashcard Review</h1></header>
    <div className="mt-6 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="rounded-lg border border-border bg-card p-4">
        <label htmlFor="deck-title" className="text-sm font-semibold text-primary">New deck</label>
        <input id="deck-title" value={deckTitle} onChange={(event)=>setDeckTitle(event.target.value)} maxLength={160} className="mt-2 h-10 w-full rounded-md border border-border bg-background/60 px-3 text-sm text-primary" />
        <button type="button" disabled={creatingDeck} onClick={()=>void makeDeck()} className="mt-2 h-10 w-full rounded-md bg-accent text-xs font-semibold text-primary disabled:opacity-50">{creatingDeck?"Creating deck...":"Create deck"}</button>
        <h2 className="mt-5 text-sm font-semibold text-primary">Create from source</h2>
        <label className="mt-2 block text-[11px] text-secondary">Lesson<select id="lesson-source" className="mt-1 h-9 w-full rounded-md border border-border bg-background/60 px-2 text-xs text-primary"><option value="">Select lesson</option>{lessons.map((lesson)=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
        <button type="button" onClick={async()=>{const select=document.getElementById("lesson-source") as HTMLSelectElement|null;if(!select?.value){setMessage("Select a lesson.");return;}const result=await createLessonFlashcardDeck(select.value);setMessage(result.error??result.success??"");}} className="mt-2 h-9 w-full rounded-md border border-border text-xs text-primary">Create lesson deck</button>
        <label className="mt-3 block text-[11px] text-secondary">Approved Smart Note<select id="note-source" className="mt-1 h-9 w-full rounded-md border border-border bg-background/60 px-2 text-xs text-primary"><option value="">Select note</option>{approvedNotes.map((note)=><option key={note.id} value={note.id}>{note.title}</option>)}</select></label>
        <button type="button" onClick={async()=>{const select=document.getElementById("note-source") as HTMLSelectElement|null;if(!select?.value){setMessage("Select an approved note.");return;}const result=await createApprovedNoteFlashcardDeck(select.value);setMessage(result.error??result.success??"");}} className="mt-2 h-9 w-full rounded-md border border-border text-xs text-primary">Create note deck</button>
        <h2 className="mt-5 text-sm font-semibold text-primary">Your decks</h2>
        <div className="mt-2 grid gap-2">{decks.map((deck)=><button type="button" key={deck.id} onClick={()=>{setSelectedDeckId(deck.id);setIndex(0);setRevealed(false)}} className={`min-h-12 rounded-md border px-3 py-2 text-left text-sm ${selectedDeckId===deck.id?"border-highlight bg-highlight/10 text-primary":"border-border text-secondary"}`}>{deck.title}<span className="mt-1 block text-[10px]">{cards.filter((card)=>card.deck_id===deck.id).length} cards</span></button>)}</div>
      </aside>
      <section className="grid gap-5">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-primary">Create flashcard</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="text-xs text-secondary">Front<textarea value={front} onChange={(event)=>setFront(event.target.value)} maxLength={5000} rows={3} className="mt-2 w-full rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" /></label>
            <label className="text-xs text-secondary">Back<textarea value={back} onChange={(event)=>setBack(event.target.value)} maxLength={10000} rows={3} className="mt-2 w-full rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" /></label>
          </div>
          <button type="button" disabled={creatingDeck||!selectedDeckId} onClick={()=>void makeCard()} className="mt-3 h-10 rounded-md border border-border px-4 text-xs font-semibold text-primary disabled:opacity-50">Add card</button>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold text-primary">Study session</h2><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search cards" className="h-9 min-w-48 rounded-md border border-border bg-background/60 px-3 text-xs text-primary" /></div>
          {current ? <div className="mt-4">
            <div className="grid min-h-64 place-items-center rounded-lg border border-border bg-background/40 p-6 text-center"><div><p className="text-xs uppercase text-secondary">{revealed?"Answer":"Front"}</p><p className="mt-3 max-w-xl text-lg font-semibold leading-7 text-primary">{revealed?current.back:current.front}</p></div></div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={()=>{setIndex((value)=>Math.max(0,value-1));setRevealed(false)}} className="h-9 rounded-md border border-border px-3 text-xs text-primary">Previous</button>
              <button type="button" onClick={()=>setRevealed((value)=>!value)} className="h-9 rounded-md bg-accent px-4 text-xs font-semibold text-primary">{revealed?"Hide answer":"Reveal answer"}</button>
              <button type="button" onClick={()=>{setIndex((value)=>Math.min(deckCards.length-1,value+1));setRevealed(false)}} className="h-9 rounded-md border border-border px-3 text-xs text-primary">Next</button>
            </div>
            {revealed ? <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{(["again","hard","good","easy"] as const).map((outcome)=><button type="button" key={outcome} onClick={async()=>{const result=await rateFlashcard(current.id,outcome);setMessage(result.error ?? result.success ?? "");setRevealed(false);setIndex((value)=>Math.min(deckCards.length-1,value+1))}} className="h-10 rounded-md border border-border text-xs font-semibold text-primary">{outcome[0].toUpperCase()+outcome.slice(1)}</button>)}</div> : null}
            {editing ? <div className="mt-3 grid gap-2 rounded-md border border-border p-3">
              <label className="text-xs text-secondary">Edit front<input value={editFront} onChange={(event)=>setEditFront(event.target.value)} maxLength={5000} className="mt-1 h-9 w-full rounded-md border border-border bg-background/60 px-3 text-sm text-primary" /></label>
              <label className="text-xs text-secondary">Edit back<textarea value={editBack} onChange={(event)=>setEditBack(event.target.value)} maxLength={10000} rows={3} className="mt-1 w-full rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" /></label>
              <button type="button" onClick={async()=>{const result=await updateFlashcard(current.id,editFront,editBack);setMessage(result.error??result.success??"");if(!result.error)setEditing(false)}} className="h-9 rounded-md bg-accent text-xs font-semibold text-primary">Save edit</button>
            </div> : null}
            <div className="mt-3 flex gap-3"><button type="button" onClick={()=>{setEditing((value)=>!value);setEditFront(current.front);setEditBack(current.back)}} className="text-xs text-highlight">Edit this card</button><button type="button" onClick={async()=>{const result=await deleteFlashcard(current.id);setMessage(result.error ?? result.success ?? "")}} className="text-xs text-error">Delete this card</button></div>
          </div> : <p className="mt-6 text-sm text-secondary">Create or select a deck to begin.</p>}
        </div>
        {message ? <p role="status" className="text-xs text-highlight">{message}</p> : null}
      </section>
    </div>
  </main>;
}
