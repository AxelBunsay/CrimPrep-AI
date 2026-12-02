"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { materialSchema, reviewSchema, sectionSchema, subjectSchema, topicSchema } from "@/lib/validation/review";
import { extractPdfPages } from "@/lib/pdf/extract";

export type WorkspaceActionState = { error?: string; fieldErrors?: Record<string, string[]> } | undefined;

async function getAuthorizedWorkspace() {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  return { user, supabase };
}

export async function createSubject(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = subjectSchema.safeParse({ name: formData.get("name"), description: formData.get("description"), color: formData.get("color") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in and configure Supabase before creating subjects." };
  const { error } = await context.supabase.from("subjects").insert({ owner_id: context.user.id, name: parsed.data.name, description: parsed.data.description || null, color: parsed.data.color || null });
  if (error) return { error: "Could not create the subject." };
  revalidatePath("/subjects");
  return { error: "Subject created." };
}

export async function updateSubject(id: string, _state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = subjectSchema.safeParse({ name: formData.get("name"), description: formData.get("description"), color: formData.get("color") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before updating subjects." };
  const { error } = await context.supabase.from("subjects").update({ name: parsed.data.name, description: parsed.data.description || null, color: parsed.data.color || null, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", context.user.id);
  if (error) return { error: "Could not update the subject." };
  revalidatePath("/subjects");
  return { error: "Subject updated." };
}

export async function archiveSubject(id: string) {
  const context = await getAuthorizedWorkspace();
  if (!context) redirect("/login");
  await context.supabase.from("subjects").update({ archived: true }).eq("id", id).eq("owner_id", context.user.id);
  revalidatePath("/subjects");
}

export async function deleteSubject(id: string) {
  const context = await getAuthorizedWorkspace();
  if (!context) redirect("/login");
  await context.supabase.from("subjects").delete().eq("id", id).eq("owner_id", context.user.id);
  revalidatePath("/subjects");
}

export async function createTopic(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = topicSchema.safeParse({ subjectId: formData.get("subjectId"), title: formData.get("title"), description: formData.get("description") });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before adding topics." };
  const subject = await context.supabase.from("subjects").select("id").eq("id", parsed.data.subjectId).eq("owner_id", context.user.id).maybeSingle();
  if (!subject.data) return { error: "The selected subject does not belong to this account." };
  const { error } = await context.supabase.from("topics").insert({ owner_id: context.user.id, subject_id: parsed.data.subjectId, title: parsed.data.title, description: parsed.data.description || null });
  if (error) return { error: "Could not create the topic." };
  revalidatePath("/subjects");
  revalidatePath("/review");
  return { error: "Topic created." };
}

export async function createSection(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = sectionSchema.safeParse({
    materialId: formData.get("materialId"), title: formData.get("title"), topicId: formData.get("topicId") || "",
    pdfPageStart: formData.get("pdfPageStart") || undefined, pdfPageEnd: formData.get("pdfPageEnd") || undefined,
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before adding chapters." };
  const material = await context.supabase.from("materials").select("id").eq("id", parsed.data.materialId).eq("owner_id", context.user.id).maybeSingle();
  if (!material.data) return { error: "The selected material does not belong to this account." };
  const { error } = await context.supabase.from("material_sections").insert({
    owner_id: context.user.id, material_id: parsed.data.materialId, topic_id: parsed.data.topicId || null,
    title: parsed.data.title, pdf_page_start: parsed.data.pdfPageStart || null, pdf_page_end: parsed.data.pdfPageEnd || null,
  });
  if (error) return { error: "Could not create the chapter." };
  revalidatePath("/library");
  return { error: "Chapter saved with PDF page indexes." };
}

export async function createMaterial(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = materialSchema.safeParse({
    subjectId: formData.get("subjectId"), title: formData.get("title"), description: formData.get("description"), personalNotes: formData.get("personalNotes"), materialType: formData.get("materialType") || "text",
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before adding materials." };

  const subject = await context.supabase.from("subjects").select("id").eq("id", parsed.data.subjectId).eq("owner_id", context.user.id).maybeSingle();
  if (!subject.data) return { error: "The selected subject does not belong to this account." };

  let storagePath: string | null = null;
  let fileName: string | null = null;
  let fileSize: number | null = null;
  let mimeType: string | null = null;
  const processingStatus = parsed.data.materialType === "pdf" ? "queued" : "ready";

  if (parsed.data.materialType === "pdf") {
    const uploadedPath = String(formData.get("storagePath") ?? "");
    const uploadedName = String(formData.get("fileName") ?? "");
    const uploadedSize = Number(formData.get("fileSize") ?? 0);
    if (!uploadedPath || !uploadedPath.startsWith(`${context.user.id}/`)) return { error: "Upload the PDF through private Storage first." };
    if (!uploadedName.toLowerCase().endsWith(".pdf")) return { error: "Only PDF files are accepted." };
    if (uploadedSize < 1 || uploadedSize > 20 * 1024 * 1024) return { error: "PDF files must be between 1 byte and 20 MB." };
    fileName = uploadedName;
    fileSize = uploadedSize;
    mimeType = "application/pdf";
    storagePath = uploadedPath;
  }

  const { error } = await context.supabase.from("materials").insert({
    owner_id: context.user.id, subject_id: parsed.data.subjectId, title: parsed.data.title,
    description: parsed.data.description || null, personal_notes: parsed.data.personalNotes || null,
    material_type: parsed.data.materialType, storage_path: storagePath, file_name: fileName,
    file_size_bytes: fileSize, mime_type: mimeType, processing_status: processingStatus,
  });
  if (error) return { error: "Could not save the material." };
  revalidatePath("/library");
  return { error: "Material saved." };
}

export async function processMaterial(id: string) {
  const context = await getAuthorizedWorkspace();
  if (!context) redirect("/login");
  const { data: material } = await context.supabase.from("materials").select("id,storage_path,owner_id").eq("id", id).eq("owner_id", context.user.id).maybeSingle();
  if (!material?.storage_path) return;

  await context.supabase.from("materials").update({ processing_status: "processing" }).eq("id", id).eq("owner_id", context.user.id);
  revalidatePath("/library");

  const { data: downloaded, error: downloadError } = await context.supabase.storage.from("review-materials").download(material.storage_path);
  if (downloadError || !downloaded) {
    await context.supabase.from("materials").update({ processing_status: "failed" }).eq("id", id).eq("owner_id", context.user.id);
    revalidatePath("/library");
    return;
  }

  try {
    const bytes = new Uint8Array(await downloaded.arrayBuffer());
    const extracted = await extractPdfPages(bytes);
    const rows = extracted.pages.filter((page) => page.text.length > 0).map((page, index) => ({
      owner_id: context.user.id,
      material_id: id,
      content: page.text,
      pdf_page_start: page.pageNumber,
      pdf_page_end: page.pageNumber,
      chunk_index: index,
    }));
    if (!rows.length) throw new Error("No usable text was extracted.");

    await context.supabase.from("material_chunks").delete().eq("material_id", id).eq("owner_id", context.user.id);
    const { error: insertError } = await context.supabase.from("material_chunks").insert(rows);
    if (insertError) throw new Error("Could not store extracted text.");

    await context.supabase.from("materials").update({ processing_status: "ready" }).eq("id", id).eq("owner_id", context.user.id);
  } catch {
    await context.supabase.from("materials").update({ processing_status: "failed" }).eq("id", id).eq("owner_id", context.user.id);
  }
  revalidatePath("/library");
}

export async function updateMaterial(id: string, _state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const parsed = materialSchema.safeParse({
    subjectId: formData.get("subjectId"),
    title: formData.get("title"),
    description: formData.get("description"),
    personalNotes: formData.get("personalNotes"),
    materialType: formData.get("materialType") || "text",
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before editing materials." };

  const subject = await context.supabase.from("subjects").select("id").eq("id", parsed.data.subjectId).eq("owner_id", context.user.id).maybeSingle();
  if (!subject.data) return { error: "The selected subject does not belong to this account." };

  const { error } = await context.supabase.from("materials").update({
    subject_id: parsed.data.subjectId,
    title: parsed.data.title,
    description: parsed.data.description || null,
    personal_notes: parsed.data.personalNotes || null,
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("owner_id", context.user.id);
  if (error) return { error: "Could not update the material." };
  revalidatePath("/library");
  revalidatePath("/review");
  return { error: "Material updated." };
}

export async function deleteMaterial(id: string) {
  const context = await getAuthorizedWorkspace();
  if (!context) redirect("/login");
  const { data: material } = await context.supabase.from("materials").select("storage_path").eq("id", id).eq("owner_id", context.user.id).maybeSingle();
  if (!material) redirect("/library");
  if (material.storage_path) {
    await context.supabase.storage.from("review-materials").remove([material.storage_path]);
  }
  await context.supabase.from("materials").delete().eq("id", id).eq("owner_id", context.user.id);
  revalidatePath("/library");
}

export async function updateReviewDraft(id: string, _state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before editing a review draft." };
  const title = String(formData.get("title") ?? "").trim();
  if (title.length < 2) return { fieldErrors: { title: ["Enter at least 2 characters."] } };
  const { error } = await context.supabase.from("review_sessions").update({ title, personal_notes: String(formData.get("personalNotes") ?? ""), updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", context.user.id);
  if (error) return { error: "Could not update the review draft." };
  revalidatePath("/review");
  return { error: "Review draft updated." };
}

export async function deleteReviewDraft(id: string) {
  const context = await getAuthorizedWorkspace();
  if (!context) redirect("/login");
  await context.supabase.from("review_sessions").delete().eq("id", id).eq("owner_id", context.user.id);
  revalidatePath("/review");
}

export async function saveReviewDraft(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const subjectIds = formData.getAll("subjectId").map(String).filter(Boolean);
  const materialIds = formData.getAll("materialId").map(String).filter(Boolean);
  const sectionIds = formData.getAll("sectionId").map(String).filter(Boolean);
  const topicIds = formData.getAll("topicId").map(String).filter(Boolean);
  const objectiveTypes = formData.getAll("objectiveType").map(String);
  const parsed = reviewSchema.safeParse({
    title: formData.get("title"), format: formData.get("format"), objectiveTypes,
    objectiveCount: formData.get("objectiveCount"), essayCount: formData.get("essayCount"),
    difficulty: formData.get("difficulty"), timed: formData.get("timed") === "on",
    timeLimitMinutes: formData.get("timeLimitMinutes") || undefined,
    language: formData.get("language"), personalNotes: formData.get("personalNotes"),
    subjectIds, materialIds, sectionIds, topicIds,
    pdfPageStart: formData.get("pdfPageStart") || undefined,
    pdfPageEnd: formData.get("pdfPageEnd") || undefined,
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  const context = await getAuthorizedWorkspace();
  if (!context) return { error: "Sign in before saving a review." };

  const { data: ownedSubjects } = await context.supabase.from("subjects").select("id").eq("owner_id", context.user.id).in("id", parsed.data.subjectIds);
  if (!ownedSubjects || ownedSubjects.length !== parsed.data.subjectIds.length) return { error: "One or more selected subjects do not belong to this account." };

  if (parsed.data.materialIds?.length) {
    const { data: ownedMaterials } = await context.supabase.from("materials").select("id").eq("owner_id", context.user.id).in("id", parsed.data.materialIds);
    if (!ownedMaterials || ownedMaterials.length !== parsed.data.materialIds.length) return { error: "One or more selected materials do not belong to this account." };
  }
  if (parsed.data.sectionIds?.length) {
    const { data: ownedSections } = await context.supabase.from("material_sections").select("id").eq("owner_id", context.user.id).in("id", parsed.data.sectionIds);
    if (!ownedSections || ownedSections.length !== parsed.data.sectionIds.length) return { error: "One or more selected chapters do not belong to this account." };
  }
  if (parsed.data.topicIds?.length) {
    const { data: ownedTopics } = await context.supabase.from("topics").select("id").eq("owner_id", context.user.id).in("id", parsed.data.topicIds);
    if (!ownedTopics || ownedTopics.length !== parsed.data.topicIds.length) return { error: "One or more selected topics do not belong to this account." };
  }

  const coverageParts = [`${parsed.data.subjectIds.length} subject(s)`];
  if (parsed.data.materialIds?.length) coverageParts.push(`${parsed.data.materialIds.length} book(s)`);
  if (parsed.data.sectionIds?.length) coverageParts.push(`${parsed.data.sectionIds.length} chapter(s)`);
  if (parsed.data.topicIds?.length) coverageParts.push(`${parsed.data.topicIds.length} topic(s)`);

  const { data: session, error } = await context.supabase.from("review_sessions").insert({
    owner_id: context.user.id, title: parsed.data.title, status: "draft", format: parsed.data.format,
    objective_types: parsed.data.objectiveTypes, objective_count: parsed.data.objectiveCount,
    essay_count: parsed.data.essayCount, difficulty: parsed.data.difficulty, timed: parsed.data.timed,
    time_limit_minutes: parsed.data.timeLimitMinutes || null, language: parsed.data.language,
    personal_notes: parsed.data.personalNotes || null, coverage_summary: coverageParts.join(" • "),
  }).select("id").single();
  if (error || !session) return { error: "Could not save the review draft." };

  const sources: Array<Record<string, string | number>> = parsed.data.subjectIds.map((subjectId) => ({ owner_id: context.user.id, review_session_id: session.id, subject_id: subjectId }));
  for (const materialId of parsed.data.materialIds ?? []) {
    sources.push({ owner_id: context.user.id, review_session_id: session.id, material_id: materialId, ...(parsed.data.pdfPageStart ? { pdf_page_start: parsed.data.pdfPageStart } : {}), ...(parsed.data.pdfPageEnd ? { pdf_page_end: parsed.data.pdfPageEnd } : {}) });
  }
  for (const sectionId of parsed.data.sectionIds ?? []) {
    sources.push({ owner_id: context.user.id, review_session_id: session.id, section_id: sectionId, ...(parsed.data.pdfPageStart ? { pdf_page_start: parsed.data.pdfPageStart } : {}), ...(parsed.data.pdfPageEnd ? { pdf_page_end: parsed.data.pdfPageEnd } : {}) });
  }
  for (const topicId of parsed.data.topicIds ?? []) {
    sources.push({ owner_id: context.user.id, review_session_id: session.id, topic_id: topicId });
  }
  await context.supabase.from("review_session_sources").insert(sources);
  revalidatePath("/review");
  return { error: "Review draft saved." };
}
