"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { recognizeNotebookImage } from "@/lib/ocr/local-tesseract";
import { calculateOcrAccuracy } from "@/lib/ocr/accuracy";

const noteIdSchema = z.string().uuid();

export type SmartNotesActionState = { error?: string; success?: string } | undefined;

async function getSmartNotesContext() {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  return { user, supabase };
}

export async function createSmartNote(_state: SmartNotesActionState, formData: FormData): Promise<SmartNotesActionState> {
  const parsed = z.object({
    title: z.string().trim().min(1).max(160),
    manualText: z.string().max(50000).optional(),
  }).safeParse({ title: formData.get("title"), manualText: formData.get("manualText") ?? "" });
  if (!parsed.success) return { error: "Enter a valid note title and text." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before creating notes." };

  const { data: note, error } = await context.supabase.from("smart_notes").insert({
    owner_id: context.user.id,
    title: parsed.data.title,
    manual_text: parsed.data.manualText ?? "",
    search_text: `${parsed.data.title} ${parsed.data.manualText ?? ""}`.trim(),
    status: "draft",
  }).select("id").single();
  if (error || !note) return { error: "Could not create the note." };

  await context.supabase.from("smart_note_revisions").insert({
    note_id: note.id,
    owner_id: context.user.id,
    version: 1,
    revision_type: "manual",
    text_snapshot: parsed.data.manualText ?? "",
    revision_note: "Initial manual note",
  });
  revalidatePath("/notes");
  return { success: note.id };
}

export async function updateSmartNote(noteId: string, title: string, text: string, approved: boolean): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  const parsed = z.object({ title: z.string().trim().min(1).max(160), text: z.string().max(50000) }).safeParse({ title, text });
  if (!parsedId.success || !parsed.success) return { error: "Invalid note data." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before editing notes." };

  const { data: note } = await context.supabase.from("smart_notes").select("id,approved_text")
    .eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is not available." };

  const { data: latest } = await context.supabase.from("smart_note_revisions").select("version")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("version", { ascending: false }).limit(1).maybeSingle();
  const version = Number(latest?.version ?? 0) + 1;

  const update: Record<string, unknown> = {
    title: parsed.data.title,
    manual_text: parsed.data.text,
    approved_text: approved ? parsed.data.text : note.approved_text,
    status: approved ? "approved" : "ready_for_review",
    approved_at: approved ? new Date().toISOString() : null,
    search_text: `${parsed.data.title} ${parsed.data.text}`.trim(),
    updated_at: new Date().toISOString(),
  };
  const { error } = await context.supabase.from("smart_notes").update(update)
    .eq("id", parsedId.data).eq("owner_id", context.user.id);
  if (error) return { error: "Could not save the note." };

  await context.supabase.from("smart_note_revisions").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    version,
    revision_type: approved ? "approved" : "user_edit",
    text_snapshot: parsed.data.text,
    revision_note: approved ? "User-approved revision" : "User-edited revision",
  });
  revalidatePath("/notes");
  return { success: approved ? "Note approved." : "Note saved." };
}

export async function registerSmartNotePage(noteId: string, page: {
  storagePath: string; processedStoragePath?: string; originalName: string; mimeType: "image/jpeg" | "image/png" | "image/webp"; size: number; sha256: string; width?: number; height?: number;
}): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before uploading pages." };
  if (!page.storagePath.startsWith(`${context.user.id}/`) || page.size < 1 || page.size > 10 * 1024 * 1024) {
    return { error: "Invalid private image upload." };
  }
  if (!["image/jpeg","image/png","image/webp"].includes(page.mimeType)) return { error: "Use JPEG, PNG, or WebP images." };

  const { data: note } = await context.supabase.from("smart_notes").select("id").eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is not available." };

  const { data: existingPages } = await context.supabase.from("smart_note_pages").select("id,page_order,sha256")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("page_order", { ascending: false }).limit(20);
  if ((existingPages ?? []).some((item) => item.sha256 === page.sha256)) return { error: "Duplicate image detected." };
  const pageOrder = (existingPages?.[0]?.page_order ?? 0) + 1;
  if (pageOrder > 20) return { error: "A note may contain at most 20 pages." };

  const qualityWarning = !page.width || !page.height || page.width < 900 || page.height < 900
    ? "Low resolution or missing dimensions"
    : null;
  const { error } = await context.supabase.from("smart_note_pages").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    page_order: pageOrder,
    storage_path: page.storagePath,
    original_name: page.originalName,
    mime_type: page.mimeType,
    file_size_bytes: page.size,
    sha256: page.sha256,
    width: page.width ?? null,
    height: page.height ?? null,
    processed_storage_path: page.processedStoragePath ?? null,
    quality_warning: qualityWarning,
  });
  if (error) return { error: "Could not register the image page." };
  revalidatePath("/notes");
  return { success: "Page added." };
}

export async function runMockSmartNoteOcr(noteId: string): Promise<SmartNotesActionState> {
  if (process.env.SMART_NOTES_MOCK_OCR_ENABLED !== "true") {
    return { error: "Deterministic mock OCR is disabled. Use local OCR only." };
  }
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before processing notes." };

  const { data: note } = await context.supabase.from("smart_notes").select("id,title,manual_text,status").eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is not available." };

  const { data: pages } = await context.supabase.from("smart_note_pages").select("id,page_order,original_name").eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("page_order");
  const duplicateKey = `${context.user.id}:${parsedId.data}:mock-ocr-v1`;
  const { data: existing } = await context.supabase.from("smart_note_processing_jobs").select("id,status").eq("owner_id", context.user.id).eq("duplicate_request_key", duplicateKey).maybeSingle();
  if (existing && ["queued","processing","completed"].includes(existing.status)) return { success: "Deterministic mock transcription is already available or queued." };

  const raw = (pages?.length ?? 0)
    ? `Deterministic mock transcription\nNo real handwriting recognition was performed.\n${(pages ?? []).map((page) => `Page ${page.page_order}: [unreadable image - manual transcription required]`).join("\n")}`
    : `Deterministic mock transcription\nNo notebook pages are attached. Manual text remains user-owned and unchanged.`;

  const { data: job, error: jobError } = await context.supabase.from("smart_note_processing_jobs").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    status: "completed",
    processor: "mock",
    mode: "deterministic_mock",
    consent_confirmed: false,
    raw_result: raw,
    uncertain_terms: [{ term: "[unreadable]", reason: "Mock OCR never interprets handwriting" }],
    duplicate_request_key: duplicateKey,
    completed_at: new Date().toISOString(),
  }).select("id").single();
  if (jobError || !job) return { error: "Could not create the mock transcription job." };

  await context.supabase.from("smart_notes").update({
    raw_transcription: raw,
    uncertain_terms: [{ term: "[unreadable]", reason: "Mock OCR never interprets handwriting" }],
    status: "ready_for_review",
    updated_at: new Date().toISOString(),
  }).eq("id", parsedId.data).eq("owner_id", context.user.id);

  await context.supabase.from("smart_note_revisions").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    version: 1,
    revision_type: "raw_transcription",
    text_snapshot: raw,
    revision_note: "Deterministic mock transcription; no real OCR",
  });
  revalidatePath("/notes");
  return { success: "Deterministic mock transcription created. No real handwriting recognition was performed." };
}

export async function runSmartNoteOcr(noteId: string, pageId?: string, consentConfirmed = false): Promise<SmartNotesActionState & { text?: string; confidence?: number }> {
  const parsedId = noteIdSchema.safeParse(noteId);
  const parsedPage = pageId ? noteIdSchema.safeParse(pageId) : { success: true as const, data: undefined };
  if (!parsedId.success || !parsedPage.success) return { error: "Invalid recognition request." };
  if (!consentConfirmed) return { error: "Explicit consent is required before local handwriting recognition." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before processing notes." };

  const { data: note } = await context.supabase.from("smart_notes").select("id")
    .eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is not available." };

  let pageQuery = context.supabase.from("smart_note_pages").select("id,storage_path,processed_storage_path,page_order")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id);
  if (parsedPage.data) pageQuery = pageQuery.eq("id", parsedPage.data);
  const { data: pages, error: pageError } = await pageQuery.order("page_order");
  if (pageError || !pages?.length) return { error: "No authorized notebook page is available." };

  const duplicateTexts: string[] = [];
  let lowestConfidence = 100;
  for (const page of pages) {
    const duplicateKey = `${context.user.id}:${parsedId.data}:${page.id}:tesseract-eng-fil-v1`;
    const { data: existing } = await context.supabase.from("smart_note_processing_jobs")
      .select("id,status,raw_result,recognition_confidence")
      .eq("owner_id", context.user.id).eq("duplicate_request_key", duplicateKey).maybeSingle();
    if (existing && existing.status === "completed" && existing.raw_result) {
      duplicateTexts.push(existing.raw_result);
      lowestConfidence = Math.min(lowestConfidence, Number(existing.recognition_confidence ?? 100));
      continue;
    }
    if (existing?.status === "processing") return { error: "Local OCR is already processing this page. Wait briefly, then refresh." };

    let job: { id: string };
    if (existing?.status === "failed") {
      const { data: retriedJob, error: retryError } = await context.supabase.from("smart_note_processing_jobs").update({
        status: "processing",
        error_message: null,
        retry_count: 1,
        updated_at: new Date().toISOString(),
      }).eq("id", existing.id).eq("owner_id", context.user.id).select("id").single();
      if (retryError || !retriedJob) return { error: "Could not retry the local OCR job." };
      job = retriedJob;
    } else {
      const { data: insertedJob, error: jobError } = await context.supabase.from("smart_note_processing_jobs").insert({
        note_id: parsedId.data,
        page_id: page.id,
        owner_id: context.user.id,
        status: "processing",
        processor: "local",
        mode: "local_ocr",
        consent_confirmed: true,
        duplicate_request_key: duplicateKey,
      }).select("id").single();
      if (jobError || !insertedJob) return { error: "Could not start the local OCR job." };
      job = insertedJob;
    }

    await context.supabase.from("smart_note_pages").update({
      recognition_status: "processing",
    }).eq("id", page.id).eq("owner_id", context.user.id);

    const recognitionPath = page.processed_storage_path ?? page.storage_path;
    const { data: downloaded, error: downloadError } = await context.supabase.storage
      .from("smart-notes").download(recognitionPath);
    if (downloadError || !downloaded) {
      await context.supabase.from("smart_note_processing_jobs").update({
        status: "failed",
        error_message: "Could not download the private page.",
        retry_count: 1,
        updated_at: new Date().toISOString(),
      }).eq("id", job.id).eq("owner_id", context.user.id);
      await context.supabase.from("smart_note_pages").update({ recognition_status: "failed" })
        .eq("id", page.id).eq("owner_id", context.user.id);
      continue;
    }

    try {
      const result = await recognizeNotebookImage(Buffer.from(await downloaded.arrayBuffer()));
      const pageText = result.text || "[No readable text detected]";
      const uncertain = result.text
        ? result.uncertainTerms.map((term) => ({ term: term.term, confidence: term.confidence, reason: "Low local OCR confidence" }))
        : [{ term: "[unreadable]", confidence: 0, reason: "No readable text detected" }];
      await context.supabase.from("smart_note_processing_jobs").update({
        status: "completed",
        raw_result: pageText,
        uncertain_terms: uncertain,
        recognition_confidence: result.confidence,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", job.id).eq("owner_id", context.user.id);
      await context.supabase.from("smart_note_pages").update({
        recognition_status: "completed",
        recognition_confidence: result.confidence,
        last_recognized_at: new Date().toISOString(),
      }).eq("id", page.id).eq("owner_id", context.user.id);
      duplicateTexts.push(`Page ${page.page_order}: ${pageText}`);
      lowestConfidence = Math.min(lowestConfidence, result.confidence);
    } catch {
      await context.supabase.from("smart_note_processing_jobs").update({
        status: "failed",
        error_message: "Local OCR engine could not process this page.",
        retry_count: 1,
        updated_at: new Date().toISOString(),
      }).eq("id", job.id).eq("owner_id", context.user.id);
      await context.supabase.from("smart_note_pages").update({ recognition_status: "failed" })
        .eq("id", page.id).eq("owner_id", context.user.id);
    }
  }

  if (!duplicateTexts.length) return { error: "Recognition failed. Retry the page after checking image quality." };
  const raw = duplicateTexts.join("\n\n");
  await context.supabase.from("smart_notes").update({
    raw_transcription: raw,
    uncertain_terms: [{ term: "[review-needed]", reason: "Local OCR can misread handwriting; verify before approval" }],
    status: "ready_for_review",
    updated_at: new Date().toISOString(),
  }).eq("id", parsedId.data).eq("owner_id", context.user.id);

  const { data: latest } = await context.supabase.from("smart_note_revisions").select("version")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("version", { ascending: false }).limit(1).maybeSingle();
  await context.supabase.from("smart_note_revisions").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    version: Number(latest?.version ?? 0) + 1,
    revision_type: "raw_transcription",
    text_snapshot: raw,
    revision_note: "Local Tesseract.js OCR; English and Filipino language data",
  });
  revalidatePath("/notes");
  return {
    success: "Local handwriting recognition completed. Review and edit the transcription before approval.",
    text: raw,
    confidence: lowestConfidence,
  };
}

export async function updateProcessedSmartNotePage(noteId: string, pageId: string, processedStoragePath: string): Promise<SmartNotesActionState> {
  const parsedNote = noteIdSchema.safeParse(noteId);
  const parsedPage = noteIdSchema.safeParse(pageId);
  if (!parsedNote.success || !parsedPage.success) return { error: "Invalid processed page." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before editing pages." };
  if (!processedStoragePath.startsWith(`${context.user.id}/${parsedNote.data}/processed/`) || !processedStoragePath.endsWith(".jpg")) {
    return { error: "Invalid processed image path." };
  }
  const { error } = await context.supabase.from("smart_note_pages").update({
    processed_storage_path: processedStoragePath,
    recognition_status: "not_processed",
  }).eq("id", parsedPage.data).eq("note_id", parsedNote.data).eq("owner_id", context.user.id);
  if (error) return { error: "Could not save the processed image." };
  revalidatePath("/notes");
  return { success: "Processed page saved. Original image preserved separately." };
}

export async function reorderSmartNotePages(noteId: string, pageIds: string[]): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success || pageIds.length < 1 || pageIds.length > 20) return { error: "Invalid page order." };
  if (new Set(pageIds).size !== pageIds.length) return { error: "Page order contains duplicates." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before ordering pages." };
  const { data: pages } = await context.supabase.from("smart_note_pages").select("id")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id);
  const allowed = new Set((pages ?? []).map((page) => page.id));
  if (!pageIds.every((id) => allowed.has(id)) || pageIds.length !== allowed.size) return { error: "Invalid notebook pages." };
  for (const [index, pageId] of pageIds.entries()) {
    const { error } = await context.supabase.from("smart_note_pages").update({ page_order: index + 1 })
      .eq("id", pageId).eq("note_id", parsedId.data).eq("owner_id", context.user.id);
    if (error) return { error: "Could not reorder pages." };
  }
  revalidatePath("/notes");
  return { success: "Page order saved." };
}

export async function evaluateSmartNoteOcr(noteId: string, manuallyVerifiedText: string): Promise<SmartNotesActionState & { accuracy?: ReturnType<typeof calculateOcrAccuracy> }> {
  const parsedId = noteIdSchema.safeParse(noteId);
  const parsedText = z.string().trim().min(1).max(50000).safeParse(manuallyVerifiedText);
  if (!parsedId.success || !parsedText.success) return { error: "Enter a complete manually verified transcription." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before evaluating OCR accuracy." };
  const { data: note } = await context.supabase.from("smart_notes").select("id,raw_transcription")
    .eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is unavailable." };
  const extracted = String(note.raw_transcription ?? "").trim();
  if (!extracted) return { error: "Recognize the notebook page before evaluating accuracy." };
  const accuracy = calculateOcrAccuracy(extracted, parsedText.data);
  return { success: "OCR accuracy evaluated against the manually verified transcription.", accuracy };
}

export async function restoreSmartNoteRevision(noteId: string, revisionId: string): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  const parsedRevision = noteIdSchema.safeParse(revisionId);
  if (!parsedId.success || !parsedRevision.success) return { error: "Invalid revision." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before restoring revisions." };
  const { data: revision } = await context.supabase.from("smart_note_revisions").select("text_snapshot")
    .eq("id", parsedRevision.data).eq("note_id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!revision) return { error: "This revision is unavailable." };
  const { data: note } = await context.supabase.from("smart_notes").select("title,approved_text,status")
    .eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is unavailable." };
  if (note.status === "approved") return { error: "Restore requires creating a new revision; this approved revision remains immutable." };

  const { data: latest } = await context.supabase.from("smart_note_revisions").select("version")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("version", { ascending: false }).limit(1).maybeSingle();
  await context.supabase.from("smart_notes").update({
    manual_text: revision.text_snapshot,
    status: "ready_for_review",
    search_text: `${note.title} ${revision.text_snapshot}`.trim(),
    updated_at: new Date().toISOString(),
  }).eq("id", parsedId.data).eq("owner_id", context.user.id);
  await context.supabase.from("smart_note_revisions").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    version: Number(latest?.version ?? 0) + 1,
    revision_type: "user_edit",
    text_snapshot: revision.text_snapshot,
    revision_note: "Restored an earlier revision",
  });
  revalidatePath("/notes");
  return { success: "Earlier revision restored as a new revision." };
}

export async function classifySmartNote(noteId: string): Promise<SmartNotesActionState & { suggestion?: { subjectId?: string; subjectLabel?: string; coverageId?: string; coverageTitle?: string; lessonId?: string; lessonTitle?: string } }> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before classifying notes." };

  const { data: note } = await context.supabase.from("smart_notes").select("id,title,manual_text,raw_transcription,approved_text").eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is not available." };
  const [{ data: subjects }, { data: areas }, { data: modules }, { data: lessons }] = await Promise.all([
    context.supabase.from("exam_blueprint_subjects").select("id,subject_code,official_name").order("sort_order"),
    context.supabase.from("learning_coverage_areas").select("id,title,blueprint_subject_id").order("sort_order"),
    context.supabase.from("learning_modules").select("id,title,coverage_area_id").order("sort_order"),
    context.supabase.from("learning_lessons").select("id,title,module_id,keywords,status,verification_status").eq("status","published").eq("verification_status","verified").order("sort_order"),
  ]);
  const text = `${note.title} ${note.manual_text ?? ""} ${note.raw_transcription ?? ""} ${note.approved_text ?? ""}`.toLowerCase();
  let bestSubject: { id: string; subject_code: string; official_name: string } | undefined;
  let bestScore = 0;
  for (const subject of subjects ?? []) {
    const terms = [subject.subject_code.replaceAll("_", " "), subject.official_name.toLowerCase()];
    const score = terms.reduce((sum, term) => sum + (text.includes(term) ? 2 : 0), 0);
    if (score > bestScore) { bestSubject = subject as typeof bestSubject; bestScore = score; }
  }
  const eligibleAreas = (areas ?? []).filter((area) => !bestSubject?.id || area.blueprint_subject_id === bestSubject.id);
  const bestArea = eligibleAreas
    .map((area) => ({ area, score: text.includes(area.title.toLowerCase()) ? area.title.length > 0 ? 3 : 0 : 0 }))
    .sort((a, b) => b.score - a.score)[0];
  let bestLesson: { id: string; title: string; module_id: string } | undefined;
  let lessonScore = 0;
  for (const lesson of lessons ?? []) {
    const lessonModule = (modules ?? []).find((item) => item.id === lesson.module_id);
    if (bestArea?.area.id && lessonModule?.coverage_area_id !== bestArea.area.id) continue;
    const keywords = Array.isArray(lesson.keywords) ? lesson.keywords.map((keyword) => String(keyword).toLowerCase()) : [];
    const score = [lesson.title.toLowerCase(), ...keywords].reduce((sum, term) => sum + (term && text.includes(term) ? 1 : 0), 0);
    if (score > lessonScore) { bestLesson = lesson as typeof bestLesson; lessonScore = score; }
  }
  const suggestion = {
    subjectId: bestSubject?.id,
    subjectLabel: bestSubject?.official_name,
    coverageId: bestArea?.score ? bestArea.area.id : undefined,
    coverageTitle: bestArea?.score ? bestArea.area.title : undefined,
    lessonId: lessonScore ? bestLesson?.id : undefined,
    lessonTitle: lessonScore ? bestLesson?.title : undefined,
  };

  await context.supabase.from("smart_notes").update({
    suggested_classification: suggestion,
    classification_status: bestScore > 0 || (bestArea?.score ?? 0) > 0 ? "suggested" : "unclassified",
    blueprint_subject_id: bestSubject?.id ?? null,
    coverage_area_id: suggestion.coverageId ?? null,
    lesson_id: suggestion.lessonId ?? null,
    updated_at: new Date().toISOString(),
  }).eq("id", parsedId.data).eq("owner_id", context.user.id);
  if (bestSubject?.id) {
    await context.supabase.from("smart_note_curriculum_links").insert({
      note_id: parsedId.data,
      owner_id: context.user.id,
      blueprint_subject_id: bestSubject.id,
      coverage_area_id: suggestion.coverageId ?? null,
      lesson_id: suggestion.lessonId ?? null,
      association_status: "suggested",
      confidence: bestScore > 0 ? 70 : 30,
    });
  }
  revalidatePath("/notes");
  return { success: bestScore > 0 || (bestArea?.score ?? 0) > 0 ? "Classification suggestion saved for review." : "No reliable subject suggestion found.", suggestion };
}

export async function enhanceSmartNote(noteId: string): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before creating study enhancements." };
  const { data: note } = await context.supabase.from("smart_notes").select("id,title,status,approved_text,manual_text,raw_transcription")
    .eq("id", parsedId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!note) return { error: "This note is unavailable." };
  const source = String(note.approved_text || note.manual_text || note.raw_transcription || "");
  if (!source.trim()) return { error: "Add text before generating study enhancements." };
  const sentences = source.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
  const summary = sentences.slice(0, Math.min(5, sentences.length)).join(" ");
  const headings = [...source.matchAll(/^#{1,3}\s+(.+)$/gm)].map((match) => match[1]).slice(0, 10);
  const terms = [...new Set(source.toLowerCase().match(/[a-z][a-z-]{4,}/g) ?? [])].slice(0, 12);
  const flashcards = terms.slice(0, 8).map((term) => `Term: ${term}\nReview prompt: Explain this term in the context of these notes.`);
  const enhanced = [
    "Deterministic study suggestions; not AI-generated legal conclusions.",
    `\n## Suggested summary\n${summary || "No summary could be derived safely."}`,
    headings.length ? `\n## Headings detected\n${headings.map((heading) => `- ${heading}`).join("\n")}` : "",
    flashcards.length ? `\n## Suggested flashcards\n${flashcards.join("\n\n")}` : "",
    "\n## Safety check\nConceptual review only. Verify legal rules, elements, exceptions, and current sources before use.",
  ].join("\n");
  const { error } = await context.supabase.from("smart_notes").update({
    enhanced_text: enhanced,
    status: note.status,
    updated_at: new Date().toISOString(),
  }).eq("id", parsedId.data).eq("owner_id", context.user.id);
  if (error) return { error: "Could not save study enhancements." };
  const { data: latest } = await context.supabase.from("smart_note_revisions").select("version")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id).order("version", { ascending: false }).limit(1).maybeSingle();
  await context.supabase.from("smart_note_revisions").insert({
    note_id: parsedId.data,
    owner_id: context.user.id,
    version: Number(latest?.version ?? 0) + 1,
    revision_type: "enhanced",
    text_snapshot: enhanced,
    revision_note: "Deterministic, AI-disabled study suggestions",
  });
  revalidatePath("/notes");
  return { success: "Study suggestions saved separately from the original and approved text." };
}

export async function setSmartNoteSubject(noteId: string, subjectId: string | null): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  if (subjectId !== null && !noteIdSchema.safeParse(subjectId).success) return { error: "Invalid subject." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before changing classification." };
  const update = subjectId
    ? { custom_subject_id: subjectId, classification_status: "manual", updated_at: new Date().toISOString() }
    : { custom_subject_id: null, blueprint_subject_id: null, coverage_area_id: null, lesson_id: null, classification_status: "unclassified", updated_at: new Date().toISOString() };
  const { error } = await context.supabase.from("smart_notes").update(update)
    .eq("id", parsedId.data).eq("owner_id", context.user.id);
  if (error) return { error: "Could not save the manual subject." };
  revalidatePath("/notes");
  return { success: subjectId ? "Manual subject saved." : "Note marked uncategorized." };
}

export async function deleteSmartNote(noteId: string): Promise<SmartNotesActionState> {
  const parsedId = noteIdSchema.safeParse(noteId);
  if (!parsedId.success) return { error: "Invalid note." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before deleting notes." };

  const { data: pages } = await context.supabase.from("smart_note_pages").select("storage_path")
    .eq("note_id", parsedId.data).eq("owner_id", context.user.id);
  if (pages?.length) {
    await context.supabase.storage.from("smart-notes").remove(pages.map((page) => page.storage_path));
  }
  await context.supabase.from("smart_notes").delete().eq("id", parsedId.data).eq("owner_id", context.user.id);
  revalidatePath("/notes");
  return { success: "Note and private pages deleted." };
}

export async function createSignedSmartNotePageUrl(noteId: string, pageId: string): Promise<{ url?: string; error?: string }> {
  const parsedNote = noteIdSchema.safeParse(noteId);
  const parsedPage = noteIdSchema.safeParse(pageId);
  if (!parsedNote.success || !parsedPage.success) return { error: "Invalid page." };
  const context = await getSmartNotesContext();
  if (!context) return { error: "Sign in before viewing images." };
  const { data: page } = await context.supabase.from("smart_note_pages").select("storage_path")
    .eq("id", parsedPage.data).eq("note_id", parsedNote.data).eq("owner_id", context.user.id).maybeSingle();
  if (!page) return { error: "Page unavailable." };
  const { data, error } = await context.supabase.storage.from("smart-notes").createSignedUrl(page.storage_path, 300);
  if (error || !data?.signedUrl) return { error: "Could not authorize image access." };
  return { url: data.signedUrl };
}
