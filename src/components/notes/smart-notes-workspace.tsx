"use client";

import { useEffect, useState } from "react";
import NextImage from "next/image";
import Link from "next/link";
import { Camera, Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { classifySmartNote, createSignedSmartNotePageUrl, createSmartNote, deleteSmartNote, enhanceSmartNote, evaluateSmartNoteOcr, registerSmartNotePage, reorderSmartNotePages, restoreSmartNoteRevision, runSmartNoteOcr, setSmartNoteSubject, updateProcessedSmartNotePage, updateSmartNote } from "@/app/actions/smart-notes";

type PageRow = { id: string; page_order: number; storage_path: string; processed_storage_path?: string | null; recognition_status?: string; recognition_confidence?: number | null; original_name: string; mime_type: string; file_size_bytes: number; sha256: string; quality_warning: string | null };
type RevisionRow = { id: string; version: number; revision_type: string; text_snapshot: string; revision_note: string | null; created_at: string };
type JobRow = { id: string; status: string; processor: string; mode: string; raw_result: string | null; uncertain_terms: unknown };
type NoteRow = { id: string; title: string; status: string; manual_text: string; raw_transcription: string | null; approved_text: string | null; enhanced_text: string | null; uncertain_terms: unknown; updated_at: string };

function PrivatePagePreview({ noteId, page }: { noteId: string; page: PageRow }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState({ left: 0, top: 0, width: 100, height: 100 });
  const [processingMessage, setProcessingMessage] = useState("");

  useEffect(() => {
    let active = true;
    void createSignedSmartNotePageUrl(noteId, page.id).then((result) => {
      if (!active) return;
      if (result.url) setUrl(result.url);
      else setError(result.error ?? "Preview unavailable.");
    });
    return () => { active = false; };
  }, [noteId, page.id]);

  if (error) return <p className="grid min-h-32 place-items-center text-[11px] text-warning">{error}</p>;
  if (!url) return <p className="grid min-h-32 place-items-center text-[11px] text-secondary">Loading private preview...</p>;
  async function saveProcessedPage() {
    setProcessingMessage("Saving processed copy...");
    const supabase = createClient();
    if (!supabase) { setProcessingMessage("Supabase is not configured."); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setProcessingMessage("Sign in to edit this page."); return; }
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const candidate = new Image();
      candidate.onload = () => resolve(candidate);
      candidate.onerror = () => reject(new Error("Could not decode preview."));
      candidate.src = url;
    }).catch(() => null);
    if (!image) { setProcessingMessage("Could not process this page."); return; }
    const sourceX = Math.round(image.naturalWidth * crop.left / 100);
    const sourceY = Math.round(image.naturalHeight * crop.top / 100);
    const sourceWidth = Math.max(1, Math.round(image.naturalWidth * crop.width / 100));
    const sourceHeight = Math.max(1, Math.round(image.naturalHeight * crop.height / 100));
    const rotateQuarter = ((rotation % 360) + 360) % 360 / 90;
    const swap = rotateQuarter % 2 === 1;
    const canvas = document.createElement("canvas");
    canvas.width = swap ? sourceHeight : sourceWidth;
    canvas.height = swap ? sourceWidth : sourceHeight;
    const context = canvas.getContext("2d");
    if (!context) { setProcessingMessage("Image processing is unavailable."); return; }
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotateQuarter * Math.PI / 2);
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, -sourceWidth / 2, -sourceHeight / 2, sourceWidth, sourceHeight);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) { setProcessingMessage("Could not encode the processed page."); return; }
    const processedPath = `${userData.user.id}/${noteId}/processed/${crypto.randomUUID()}.jpg`;
    const { error: uploadError } = await supabase.storage.from("smart-notes").upload(processedPath, blob, { contentType: "image/jpeg", upsert: false });
    if (uploadError) { setProcessingMessage("Could not upload the processed copy."); return; }
    const result = await updateProcessedSmartNotePage(noteId, page.id, processedPath);
    setProcessingMessage(result?.error ?? result?.success ?? "");
  }

  return <div>
    <NextImage src={url} alt={`Private notebook page ${page.page_order}`} width={1000} height={1400} unoptimized className="max-h-64 w-full object-contain" style={{ transform: `rotate(${rotation}deg)` }} />
    <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-secondary">
      <button type="button" onClick={() => setRotation((value) => (value + 90) % 360)} className="rounded border border-border px-2 py-1 text-primary">Rotate 90°</button>
      <button type="button" onClick={() => setCrop({ left: 0, top: 0, width: 100, height: 100 })} className="rounded border border-border px-2 py-1 text-primary">Reset crop</button>
      <label>Left crop<input type="range" min={0} max={40} value={crop.left} onChange={(event) => setCrop((value) => ({ ...value, left: Number(event.target.value) }))} className="w-full" /></label>
      <label>Top crop<input type="range" min={0} max={40} value={crop.top} onChange={(event) => setCrop((value) => ({ ...value, top: Number(event.target.value) }))} className="w-full" /></label>
      <label>Width<input type="range" min={50} max={100} value={crop.width} onChange={(event) => setCrop((value) => ({ ...value, width: Number(event.target.value) }))} className="w-full" /></label>
      <label>Height<input type="range" min={50} max={100} value={crop.height} onChange={(event) => setCrop((value) => ({ ...value, height: Number(event.target.value) }))} className="w-full" /></label>
      <button type="button" onClick={() => void saveProcessedPage()} className="col-span-2 rounded border border-border px-2 py-1 text-primary">Save processed copy</button>
    </div>
    {processingMessage ? <p className="mt-1 text-[10px] text-highlight">{processingMessage}</p> : null}
  </div>;
}

export function SmartNotesWorkspace({ notes, subjects }: { notes: NoteRow[]; subjects: Array<{ id: string; name: string }> }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(notes[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [manualText, setManualText] = useState("");
  const [createMessage, setCreateMessage] = useState("");
  const [pageMessage, setPageMessage] = useState("");

  const selected = notes.find((note) => note.id === selectedId);
  const filtered = notes.filter((note) => `${note.title} ${note.manual_text} ${note.raw_transcription ?? ""} ${note.approved_text ?? ""}`.toLowerCase().includes(query.toLowerCase()));

  async function hashFile(file: File) {
    const bytes = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function prepareProcessedImage(file: File) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const candidate = new Image();
        candidate.onload = () => resolve(candidate);
        candidate.onerror = () => reject(new Error("Could not decode image."));
        candidate.src = objectUrl;
      });
      const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function uploadPages(files: FileList | null) {
    if (!selectedId) return;
    if (!files?.length) return;
    if (files.length > 20) {
      setPageMessage("Maximum 20 pages per note.");
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setPageMessage("Supabase is not configured.");
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setPageMessage("Sign in before uploading pages.");
      return;
    }
    for (const file of Array.from(files)) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setPageMessage(`${file.name}: unsupported format. Use JPEG, PNG, or WebP.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        setPageMessage(`${file.name}: maximum size is 10 MB.`);
        continue;
      }
      const sha256 = await hashFile(file);
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const storagePath = `${userData.user.id}/${selectedId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("smart-notes").upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        setPageMessage(`Could not upload ${file.name}.`);
        continue;
      }
      let processedStoragePath: string | undefined;
      try {
        const processed = await prepareProcessedImage(file);
        if (processed) {
          processedStoragePath = `${userData.user.id}/${selectedId}/processed/${crypto.randomUUID()}.jpg`;
          const { error: processedError } = await supabase.storage.from("smart-notes").upload(processedStoragePath, processed, {
            contentType: "image/jpeg",
            upsert: false,
          });
          if (processedError) processedStoragePath = undefined;
        }
      } catch {
        processedStoragePath = undefined;
      }
      let width: number | undefined;
      let height: number | undefined;
      const objectUrl = URL.createObjectURL(file);
      try {
        const dimensions = await new Promise<{ width: number; height: number }>((resolve) => {
          const image = new Image();
          image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
          image.onerror = () => resolve({ width: 0, height: 0 });
          image.src = objectUrl;
        });
        width = dimensions.width;
        height = dimensions.height;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
      const result = await registerSmartNotePage(selectedId, { storagePath, processedStoragePath, originalName: file.name, mimeType: file.type as "image/jpeg" | "image/png" | "image/webp", size: file.size, sha256, width, height });
      if (result?.error) setPageMessage(result.error);
    }
  }

  async function openPage(noteId: string, pageId: string) {
    const result = await createSignedSmartNotePageUrl(noteId, pageId);
    if (result.url) window.open(result.url, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Personal learning workspace</p><h1 className="mt-2 text-3xl font-semibold text-primary">Smart Notes</h1><p className="mt-2 text-sm text-secondary">Private manual, photographed, and mock-transcribed academic notes.</p></div><label className="flex h-10 min-w-64 items-center gap-2 rounded-md border border-border bg-card px-3"><Search size={16} className="text-secondary" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes" className="w-full bg-transparent text-sm text-primary outline-none" /></label></header>

      <form action={async (formData) => {
        const result = await createSmartNote(undefined, formData);
        setCreateMessage(result?.error ?? result?.success ?? "Note created.");
        if (result?.success) window.location.reload();
      }} className="mb-6 grid gap-3 rounded-lg border border-border bg-card p-4 md:grid-cols-[minmax(0,1fr)_240px]">
        <div><label htmlFor="smart-note-title" className="mb-2 block text-sm font-medium text-primary">New note title</label><input id="smart-note-title" name="title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div>
        <div><label htmlFor="smart-note-text" className="mb-2 block text-sm font-medium text-primary">Manual text</label><textarea id="smart-note-text" name="manualText" rows={3} maxLength={50000} value={manualText} onChange={(event) => setManualText(event.target.value)} className="min-h-11 w-full rounded-md border border-border bg-background/60 px-3 py-2 text-primary" /></div>
        <button type="submit" className="flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-primary md:col-span-2"><Plus size={16} />Create manual note</button>
        {createMessage ? <p role="status" className="text-xs text-highlight md:col-span-2">{createMessage}</p> : null}
      </form>

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-lg border border-border bg-card p-3"><h2 className="px-2 py-2 text-sm font-semibold text-primary">Your notes</h2><div className="mt-2 grid gap-2">{filtered.map((note) => <button key={note.id} type="button" onClick={() => setSelectedId(note.id)} className={`min-h-16 rounded-md border px-3 py-2 text-left ${selectedId === note.id ? "border-highlight bg-highlight/10" : "border-border bg-background/30"}`}><span className="block truncate text-sm font-semibold text-primary">{note.title}</span><span className="mt-1 block text-[11px] uppercase text-secondary">{note.status}</span></button>)}</div>{filtered.length === 0 ? <p className="px-2 py-6 text-xs text-secondary">No matching notes.</p> : null}</aside>

        {selected ? <SelectedNoteEditor key={selected.id} note={selected} subjects={subjects} uploadPages={uploadPages} openPage={openPage} pageMessage={pageMessage} /> : <div className="grid min-h-96 place-items-center rounded-lg border border-dashed border-border bg-card/40 text-sm text-secondary">Create or select a note.</div>}
      </div>
    </main>
  );
}

function SelectedNoteEditor({ note, subjects, uploadPages, openPage, pageMessage }: { note: NoteRow; subjects: Array<{ id: string; name: string }>; uploadPages: (files: FileList | null) => Promise<void>; openPage: (noteId: string, pageId: string) => Promise<void>; pageMessage: string }) {
  const [title, setTitle] = useState(note.title);
  const [text, setText] = useState(note.approved_text ?? note.manual_text ?? note.raw_transcription ?? "");
  const [message, setMessage] = useState("");
  const [pages, setPages] = useState<PageRow[]>([]);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [ocrConsent, setOcrConsent] = useState(false);
  const [ocrResultMessage, setOcrResultMessage] = useState("");
  const [manualTranscription, setManualTranscription] = useState("");
  const [accuracyMessage, setAccuracyMessage] = useState("");
  const [classificationSuggestion, setClassificationSuggestion] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void fetch(`/api/notes/${note.id}`).then((response) => response.ok ? response.json() : null).then((data) => {
        if (active && data) { setPages(data.pages ?? []); setRevisions(data.revisions ?? []); setJobs(data.jobs ?? []); }
      });
    };
    refresh();
    const interval = window.setInterval(refresh, 2000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [note.id]);

  useEffect(() => {
    if (note.status === "approved") return;
    const timeout = window.setTimeout(() => {
      void updateSmartNote(note.id, title, text, false).then((result) => {
        if (result?.success) setMessage("Autosaved draft; approved revisions remain unchanged.");
      });
    }, 1200);
    return () => window.clearTimeout(timeout);
  }, [note.id, note.status, title, text]);

  function insertText(before: string, after = "") {
    const textarea = document.getElementById("approved-note") as HTMLTextAreaElement | null;
    if (!textarea) {
      setText((current) => `${current}${before}${after}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = `${text.slice(0, start)}${before}${text.slice(start, end)}${after}${text.slice(end)}`;
    setText(next);
  }

  return <section className="grid gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-primary">Notebook pages</h2><label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-xs text-primary"><Camera size={14} />Add pages<input type="file" accept="image/jpeg,image/png,image/webp" multiple capture="environment" className="sr-only" onChange={(event) => void uploadPages(event.target.files)} /></label></div>
      {pageMessage ? <p role="status" className="mt-3 text-xs text-warning">{pageMessage}</p> : null}
      <label className="mt-4 flex items-start gap-2 text-xs text-secondary"><input type="checkbox" checked={ocrConsent} onChange={(event) => setOcrConsent(event.target.checked)} className="mt-0.5" /><span>I consent to local processing of these private pages. Images are not sent to an external OCR provider.</span></label>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {pages.map((page, index) => <article key={page.id} className="rounded-md border border-border bg-background/40 p-2">
          <PrivatePagePreview noteId={note.id} page={page} />
          <p className="mt-2 truncate text-xs font-medium text-primary">Page {page.page_order} · {page.original_name}</p>
          {page.quality_warning ? <p className="mt-1 text-[10px] text-warning">{page.quality_warning}</p> : null}
          {page.recognition_status ? <p className="mt-1 text-[10px] text-secondary">OCR: {page.recognition_status}{page.recognition_confidence != null ? ` · ${Math.round(page.recognition_confidence)}% confidence` : ""}</p> : null}
          <div className="mt-2 flex flex-wrap gap-1">
            <button type="button" onClick={() => void openPage(note.id, page.id)} className="rounded border border-border px-2 py-1 text-[10px] text-primary">Original</button>
            <button type="button" disabled={!ocrConsent} onClick={async () => { const result = await runSmartNoteOcr(note.id, page.id, true); setOcrResultMessage(result?.error ?? ""); if (result?.text) setText(result.text); }} className="rounded border border-border px-2 py-1 text-[10px] text-primary disabled:opacity-50">Recognize / retry</button>
            <button type="button" disabled={index === 0} onClick={async () => { const next = [...pages]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; await reorderSmartNotePages(note.id, next.map((item) => item.id)); setPages(next.map((item, order) => ({ ...item, page_order: order + 1 }))); }} className="rounded border border-border px-2 py-1 text-[10px] text-primary disabled:opacity-40">Up</button>
            <button type="button" disabled={index === pages.length - 1} onClick={async () => { const next = [...pages]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; await reorderSmartNotePages(note.id, next.map((item) => item.id)); setPages(next.map((item, order) => ({ ...item, page_order: order + 1 }))); }} className="rounded border border-border px-2 py-1 text-[10px] text-primary disabled:opacity-40">Down</button>
          </div>
        </article>)}
      </div>
      {pages.length === 0 ? <p className="mt-6 text-xs text-secondary">No private pages uploaded.</p> : null}
    </div>

    <div className="rounded-lg border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="note-title" className="mb-2 block text-sm font-medium text-primary">Note title</label><input id="note-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div><div><label htmlFor="subject-select" className="mb-2 block text-sm font-medium text-primary">Custom subject</label><select id="subject-select" onChange={async (event) => { const result = await setSmartNoteSubject(note.id, event.target.value || null); setMessage(result?.error ?? result?.success ?? ""); }} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="">Uncategorized</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div></div>
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><label htmlFor="approved-note" className="text-sm font-medium text-primary">Editable transcription</label><div className="flex flex-wrap gap-1"><button type="button" onClick={() => insertText("# ", "")} className="rounded border border-border px-2 py-1 text-[10px] text-primary">Heading</button><button type="button" onClick={() => insertText("- ", "")} className="rounded border border-border px-2 py-1 text-[10px] text-primary">List</button><button type="button" onClick={() => insertText("| Column | Column |\n|---|---|\n| Value | Value |", "")} className="rounded border border-border px-2 py-1 text-[10px] text-primary">Table</button><button type="button" disabled={!ocrConsent} onClick={async () => { const result = await runSmartNoteOcr(note.id, undefined, true); setOcrResultMessage(result?.error ?? ""); if (result?.text) setText(result.text); }} className="rounded border border-border px-2 py-1 text-[10px] font-semibold text-highlight disabled:opacity-50">Recognize all pages</button></div></div>
        <textarea id="approved-note" value={text} onChange={(event) => setText(event.target.value)} maxLength={50000} rows={16} className="w-full resize-y rounded-md border border-border bg-background/60 px-3 py-3 text-sm leading-7 text-primary" />
      </div>
      {ocrResultMessage ? <p role="status" className="mt-3 text-xs text-warning">{ocrResultMessage}</p> : null}
      {message ? <p role="status" className="mt-3 text-xs text-highlight">{message}</p> : null}
      {classificationSuggestion ? <p className="mt-2 text-xs text-secondary">Suggested classification (not official PRC mapping): {classificationSuggestion}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={async () => { const result = await classifySmartNote(note.id); setMessage(result?.error ?? result?.success ?? ""); if (result.suggestion) setClassificationSuggestion([result.suggestion.subjectLabel, result.suggestion.coverageTitle, result.suggestion.lessonTitle].filter(Boolean).join(" • ") || "No reliable classification suggestion."); }} className="h-10 rounded-md border border-border px-4 text-xs font-semibold text-primary">Suggest curriculum classification</button><button type="button" onClick={async () => { const result = await enhanceSmartNote(note.id); setMessage(result?.error ?? result?.success ?? ""); }} className="h-10 rounded-md border border-border px-4 text-xs font-semibold text-primary">Create AI-disabled study suggestions</button><button type="button" onClick={async () => { const result = await updateSmartNote(note.id,title,text,false); setMessage(result?.error ?? result?.success ?? "Note revision saved."); }} className="h-10 rounded-md border border-border px-4 text-xs font-semibold text-primary">Save revision</button><button type="button" onClick={async () => { const result = await updateSmartNote(note.id,title,text,true); setMessage(result?.error ?? result?.success ?? "Note approved."); }} className="h-10 rounded-md bg-accent px-4 text-xs font-semibold text-primary">Approve note</button><button type="button" onClick={async () => { await deleteSmartNote(note.id); window.location.reload(); }} className="h-10 rounded-md border border-error/40 px-4 text-xs font-semibold text-error">Delete note</button><Link href={`/notes/${note.id}/print`} className="flex h-10 items-center rounded-md border border-border px-4 text-xs font-semibold text-primary">Export / print PDF</Link></div>
      <div className="mt-5 rounded-md border border-border p-3">
        <label htmlFor="manual-ocr-transcription" className="block text-xs font-semibold text-primary">OCR accuracy evaluation</label>
        <p className="mt-1 text-[11px] text-secondary">Enter a manually verified transcription to compare actual extracted text. OCR confidence and accuracy are reported separately.</p>
        <textarea id="manual-ocr-transcription" value={manualTranscription} onChange={(event) => setManualTranscription(event.target.value)} maxLength={50000} rows={4} className="mt-3 w-full rounded-md border border-border bg-background/60 px-3 py-2 text-sm text-primary" />
        <button type="button" onClick={async () => { const result = await evaluateSmartNoteOcr(note.id, manualTranscription); if (result.accuracy) setAccuracyMessage(`${result.success} Character accuracy ${result.accuracy.characterAccuracy}% · Word accuracy ${result.accuracy.wordAccuracy}% · ${result.accuracy.characterErrorCount} character edits.`); else setAccuracyMessage(result.error ?? ""); }} className="mt-2 h-9 rounded-md border border-border px-3 text-xs font-semibold text-primary">Evaluate against manual transcription</button>
        {accuracyMessage ? <p role="status" className="mt-2 text-xs text-highlight">{accuracyMessage}</p> : null}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2"><div><h3 className="text-xs font-semibold uppercase text-secondary">Revision history</h3><ul className="mt-2 grid gap-2">{revisions.slice(0,8).map((revision) => <li key={revision.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-2 text-xs text-secondary"><span>v{revision.version} · {revision.revision_type}</span><button type="button" disabled={note.status === "approved"} onClick={async () => { const result = await restoreSmartNoteRevision(note.id, revision.id); setMessage(result?.error ?? result?.success ?? ""); window.location.reload(); }} className="text-highlight disabled:opacity-40">Restore</button></li>)}</ul></div><div><h3 className="text-xs font-semibold uppercase text-secondary">Processing</h3><ul className="mt-2 grid gap-2">{jobs.map((job) => <li key={job.id} className="rounded-md border border-border p-2 text-xs text-secondary">{job.mode} · {job.status}{job.status === "completed" ? " · local OCR" : ""}</li>)}</ul></div></div>
    </div>
  </section>;
}
