"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";

const decisionSchema = z.object({
  id: z.string().uuid(),
  expected: z.coerce.number().int().nonnegative(),
  action: z.enum(["submit", "resubmit", "assign", "approve", "reject", "request_revision", "publish"]),
  note: z.string().trim().max(4000),
  reviewer: z.string().uuid().optional(),
});

async function clients() {
  const user = await getAuthenticatedUser();
  const session = await createClient();
  const trusted = createTrustedServerClient();
  if (!user || !session || !trusted) return null;
  const { data: role } = await trusted.from("learning_content_reviewers")
    .select("scope,synthetic_owner").eq("user_id", user.id).maybeSingle();
  if (!role) return null;
  return { user, session, trusted, role };
}

export async function createLessonDraftRevision(form: FormData): Promise<void> {
  const ctx = await clients();
  if (!ctx || !["author", "synthetic_author"].includes(ctx.role.scope)) redirect("/lesson-review?error=access_denied");
  const lessonId = z.string().uuid().safeParse(form.get("lessonId"));
  let snapshot: unknown;
  try { snapshot = JSON.parse(String(form.get("snapshot"))); } catch { redirect("/lesson-review?error=invalid_snapshot"); }
  const parsed = z.object({ title: z.string().trim().min(3).max(240), introduction: z.string().max(5000).optional(),
    learning_objectives: z.array(z.string().min(3).max(500)).min(1).max(30), sections: z.array(z.unknown()).max(100).optional(),
    key_terms: z.array(z.unknown()).max(100).optional(), review_points: z.array(z.unknown()).max(100).optional(),
    summary: z.string().max(5000).optional(), knowledge_checks: z.array(z.unknown()).max(100).optional() }).safeParse(snapshot);
  if (!lessonId.success || !parsed.success) redirect("/lesson-review?error=invalid_snapshot");
  const { error } = await ctx.trusted.rpc("create_lesson_draft_revision", {
    p_lesson_id: lessonId.data, p_author: ctx.user.id, p_snapshot: parsed.data,
    p_note: String(form.get("note") ?? "").slice(0, 1000), p_synthetic_owner: ctx.role.synthetic_owner,
  });
  if (error) redirect("/lesson-review?error=revision_rejected");
  revalidatePath("/lesson-review");
  redirect("/lesson-review?submitted=draft");
}

export async function transitionLessonAcademicReview(form: FormData): Promise<void> {
  const ctx = await clients();
  if (!ctx) redirect("/lesson-review?error=access_denied");
  const parsed = decisionSchema.safeParse({ id: form.get("id"), expected: form.get("expected"), action: form.get("action"),
    note: form.get("note") ?? "", reviewer: form.get("reviewer") || undefined });
  if (!parsed.success) redirect("/lesson-review?error=invalid_request");
  const { data: review } = await ctx.trusted.from("learning_content_reviews")
    .select("id,author_id,synthetic_owner,assigned_reviewer,state_version,state")
    .eq("id", parsed.data.id).maybeSingle();
  if (!review || review.synthetic_owner !== ctx.role.synthetic_owner) redirect("/lesson-review?error=access_denied");
  const action = parsed.data.action;
  if (["submit", "resubmit"].includes(action) && (ctx.user.id !== review.author_id || !["author", "synthetic_author"].includes(ctx.role.scope))) redirect("/lesson-review?error=access_denied");
  if (["approve", "reject", "request_revision"].includes(action) && (ctx.user.id === review.author_id || ctx.user.id !== review.assigned_reviewer || !["academic", "synthetic_reviewer"].includes(ctx.role.scope))) redirect("/lesson-review?error=access_denied");
  if (["assign", "publish"].includes(action) && !["publisher", "synthetic_publisher"].includes(ctx.role.scope)) redirect("/lesson-review?error=access_denied");
  const { data, error } = await ctx.trusted.rpc("transition_learning_content_review", {
    p_review_id: review.id, p_expected: parsed.data.expected, p_action: action, p_actor: ctx.user.id,
    p_comment: parsed.data.note, p_reviewer: parsed.data.reviewer ?? null,
  });
  if (error || !data?.ok) redirect(`/lesson-review?error=${data?.error === "stale_decision" ? "stale_decision" : "transition_rejected"}`);
  revalidatePath("/lesson-review");
  revalidatePath("/library");
  revalidatePath("/adaptive");
  revalidatePath("/flashcards");
  redirect("/lesson-review?saved=true");
}
