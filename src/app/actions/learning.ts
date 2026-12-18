"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
import { resolveEligibleLessonSources } from "@/lib/learning/source-eligibility";

const lessonIdSchema = z.string().uuid();
const progressSchema = z.object({
  lessonId: lessonIdSchema,
  completed: z.boolean().optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
  position: z.record(z.string(), z.unknown()).optional(),
});

export async function updateLessonProgress(input: z.infer<typeof progressSchema>) {
  const parsed = progressSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid lesson progress." };
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Sign in before updating progress." };

  const { data: lesson } = await supabase
    .from("learning_lessons")
    .select("id")
    .eq("id", parsed.data.lessonId)
    .eq("status", "published")
    .eq("verification_status", "verified")
    .maybeSingle();
  if (!lesson) return { error: "This lesson is not published." };

  const update = {
    owner_id: user.id,
    lesson_id: parsed.data.lessonId,
    completed: parsed.data.completed ?? false,
    progress_percent: parsed.data.progressPercent ?? 0,
    last_position: parsed.data.position ?? {},
    completed_at: parsed.data.completed ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("user_lesson_progress").upsert(update, { onConflict: "owner_id,lesson_id" });
  if (error) return { error: "Could not save reading progress." };
  revalidatePath("/subjects");
  revalidatePath("/adaptive");
  revalidatePath("/library");
  return { success: true };
}

export async function toggleLessonBookmark(lessonId: string) {
  const parsed = lessonIdSchema.safeParse(lessonId);
  if (!parsed.success) return { error: "Invalid lesson." };
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Sign in before bookmarking lessons." };

  const { data: existing } = await supabase
    .from("user_lesson_bookmarks")
    .select("lesson_id")
    .eq("owner_id", user.id)
    .eq("lesson_id", parsed.data)
    .maybeSingle();

  const result = existing
    ? await supabase.from("user_lesson_bookmarks").delete().eq("owner_id", user.id).eq("lesson_id", parsed.data)
    : await supabase.from("user_lesson_bookmarks").insert({ owner_id: user.id, lesson_id: parsed.data });
  if (result.error) return { error: "Could not update bookmark." };
  revalidatePath("/subjects");
  revalidatePath("/library");
  return { success: true, bookmarked: !existing };
}

export async function practiceLessonSelection(lessonIds: string[]): Promise<{ error?: string; sessionId?: string }> {
  const parsed = z.array(lessonIdSchema).min(1).max(200).safeParse(lessonIds);
  if (!parsed.success) return { error: "Select at least one published lesson." };
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Sign in before starting lesson practice." };
  const { data, error } = await supabase.rpc("create_lesson_selection_practice", { p_lesson_ids: parsed.data });
  if (error) return { error: "Could not prepare the lesson practice. Please try again." };
  if (data && typeof data === "object" && "ok" in data && !data.ok) return { error: String(data.error ?? "Could not create selection practice.") };
  if (data && typeof data === "object" && "sessionId" in data) {
    revalidatePath("/review");
    revalidatePath(`/review/${String(data.sessionId)}`);
    return { sessionId: String(data.sessionId) };
  }
  return { error: "Could not create the lesson selection practice." };
}

export async function practiceLesson(lessonId: string): Promise<{ error?: string; sessionId?: string }> {
  const parsed = lessonIdSchema.safeParse(lessonId);
  if (!parsed.success) return { error: "Invalid lesson." };
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Sign in before starting lesson practice." };

  const { data: practice, error: practiceError } = await supabase.rpc("create_lesson_practice", { p_lesson_id: parsed.data });
  if (practiceError) return { error: practiceError.message };
  if (practice && typeof practice === "object" && "ok" in practice && !practice.ok) {
    return { error: String(practice.error ?? "Could not create lesson practice.") };
  }
  if (practice && typeof practice === "object" && "sessionId" in practice) {
    revalidatePath("/review");
    revalidatePath(`/review/${String(practice.sessionId)}`);
    return { sessionId: String(practice.sessionId) };
  }

  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Trusted practice configuration is unavailable." };

  const { data: lesson, error: lessonError } = await supabase.from("learning_lessons")
    .select("id,title,source_version,status,verification_status,module_id,learning_modules!inner(status)")
    .eq("id", parsed.data).eq("status", "published").eq("verification_status", "verified")
    .eq("learning_modules.status", "published").maybeSingle();
  if (lessonError || !lesson) return { error: "This lesson or revision is unavailable." };
  const { data: revisions, error: revisionsError } = await supabase.from("lesson_revisions")
    .select("id,lesson_id,version,revision_status,content_snapshot")
    .eq("lesson_id", lesson.id).eq("version", lesson.source_version).eq("revision_status", "published");
  const resolved = !revisionsError && revisions
    ? resolveEligibleLessonSources([{
      lessonId: lesson.id, moduleId: lesson.module_id, status: lesson.status,
      verificationStatus: lesson.verification_status,
      moduleStatus: (lesson.learning_modules as unknown as { status: string }).status,
      sourceVersion: lesson.source_version,
    }], revisions.map((revision) => ({
      id: revision.id, lessonId: revision.lesson_id, version: revision.version, revisionStatus: revision.revision_status,
    })), [lesson.id])
    : null;
  const current = resolved?.[0];
  const revision = revisions?.find((candidate) => candidate.id === current?.revision.id);
  const snapshot = revision?.content_snapshot as Record<string, unknown> | undefined;
  const checks = Array.isArray(snapshot?.knowledge_checks) ? snapshot.knowledge_checks as Array<Record<string, unknown>> : [];
  const lessonTitle = typeof snapshot?.title === "string" ? snapshot.title : lesson.title;
  if (!current || !revision) return { error: "This lesson or revision is unavailable." };
  if (!checks.length) return { error: "This lesson has no pre-authored knowledge checks." };

  const { data: coverage } = await supabase
    .from("learning_modules")
    .select("coverage_area_id,learning_coverage_areas(title,blueprint_subject_id)")
    .eq("id", lesson.module_id)
    .maybeSingle();
  const coverageTitle = (coverage?.learning_coverage_areas as unknown as { title?: string } | null)?.title ?? lessonTitle;

  const { data: session, error: sessionError } = await trusted.from("review_sessions").insert({
    owner_id: user.id,
    title: `Practice: ${lessonTitle}`,
    status: "saved",
    format: "quiz",
    objective_types: [...new Set(checks.map((check) => String(check.type)).filter(Boolean))],
    objective_count: checks.length,
    essay_count: 0,
    difficulty: "mixed",
    timed: false,
    time_limit_minutes: null,
    language: "english",
    personal_notes: null,
    coverage_summary: `Built-in lesson • ${coverageTitle} • revision ${revision.version}`,
  }).select("id").single();
  if (sessionError || !session) return { error: "Could not create the lesson practice session. Please try again." };

  const sourceSnapshot = {
    lesson_id: lesson.id,
    lesson_title: lessonTitle,
    revision_id: revision.id,
    revision_version: revision.version,
    source_version: lesson.source_version,
    provenance: "built-in-lesson",
  };
  const { error: sourceError } = await trusted.from("review_session_lesson_sources").insert({
    owner_id: user.id,
    review_session_id: session.id,
    lesson_id: lesson.id,
    revision_id: revision.id,
    source_snapshot: sourceSnapshot,
  });
  if (sourceError) {
    await trusted.from("review_sessions").delete().eq("id", session.id).eq("owner_id", user.id);
    return { error: "Could not preserve lesson source provenance." };
  }

  const fingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${lesson.id}:${revision.id}:${JSON.stringify(checks)}`));
  const fingerprintText = Array.from(new Uint8Array(fingerprint)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const { data: job, error: jobError } = await trusted.from("ai_generation_jobs").insert({
    owner_id: user.id,
    review_session_id: session.id,
    status: "ready",
    format: "quiz",
    objective_count: checks.length,
    essay_count: 0,
    difficulty: "mixed",
    language: "english",
    source_fingerprint: fingerprintText,
    configuration_fingerprint: fingerprintText,
    allowed_source_chunk_ids: [],
    provider: "pre-authored",
    model: `lesson-revision-${revision.version}`,
    completed_at: new Date().toISOString(),
  }).select("id").single();
  if (jobError || !job) {
    await trusted.from("review_sessions").delete().eq("id", session.id).eq("owner_id", user.id);
    return { error: "Could not prepare the practice questions." };
  }

  for (const [index, check] of checks.entries()) {
    const type = String(check.type);
    const allowedTypes = new Set(["multiple_choice", "true_false", "identification", "multiple_response", "conceptual", "situational"]);
    const questionType = allowedTypes.has(type) ? type : "conceptual";
    const publicPayload: Record<string, unknown> = {
      id: `lesson-${lesson.id}-${index + 1}`,
      type: questionType,
      question: String(check.prompt ?? ""),
      difficulty: "mixed",
      sourceLessonIds: [lesson.id],
      revisionIds: [revision.id],
      aiGenerated: false,
    };
    if (Array.isArray(check.options)) publicPayload.options = check.options;

    const { data: question, error: questionError } = await trusted.from("generated_questions").insert({
      owner_id: user.id,
      job_id: job.id,
      review_session_id: session.id,
      question_type: questionType,
      question_payload: publicPayload,
      source_chunk_ids: [],
      pdf_pages: [],
      difficulty: "easy",
      ai_generated: false,
      ambiguous: false,
      source_version: `lesson:${lesson.id}:revision:${revision.version}`,
    }).select("id").single();
    if (questionError || !question) {
      await trusted.from("review_sessions").delete().eq("id", session.id).eq("owner_id", user.id);
      return { error: "Could not insert a pre-authored question." };
    }

    const answerPayload: Record<string, unknown> = {
      correctAnswer: check.answer,
      explanation: check.explanation,
      gradingStatus: "protected",
    };
    if (Array.isArray(check.answer)) answerPayload.correctAnswers = check.answer;
    await trusted.from("generated_question_answers").insert({
      owner_id: user.id,
      question_id: question.id,
      answer_payload: answerPayload,
    });
  }

  revalidatePath("/review");
  revalidatePath(`/review/${session.id}`);
  return { sessionId: session.id };
}

export async function saveLessonNote(lessonId: string, noteText: string) {
  const parsedId = lessonIdSchema.safeParse(lessonId);
  const parsedText = z.string().trim().min(1).max(10000).safeParse(noteText);
  if (!parsedId.success || !parsedText.success) return { error: "Enter a note between 1 and 10,000 characters." };
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Sign in before saving notes." };

  const { error } = await supabase.from("user_lesson_notes").upsert({
    owner_id: user.id,
    lesson_id: parsedId.data,
    note_text: parsedText.data,
    updated_at: new Date().toISOString(),
  }, { onConflict: "owner_id,lesson_id" });
  if (error) return { error: "Could not save the note." };
  revalidatePath("/library");
  return { success: true };
}
