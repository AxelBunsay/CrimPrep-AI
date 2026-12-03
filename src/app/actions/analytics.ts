"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";

const planSchema = z.object({
  targetExamDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dailyMinutes: z.coerce.number().int().min(10).max(240),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  prioritySubjectIds: z.array(z.string().uuid()).max(20),
  reviewLengthMinutes: z.coerce.number().int().min(5).max(240),
  timezone: z.string().trim().min(1).max(100),
});

export type AnalyticsActionState = { error?: string; message?: string } | undefined;

export async function saveDifficultyOverride(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const override = z.enum(["easy", "intermediate", "hard"]).safeParse(String(formData.get("difficulty") ?? ""));
  if (!override.success) return { error: "Choose a valid difficulty." };
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to save an override." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Supabase trusted operations are unavailable." };
  const { data: preference } = await trusted.from("difficulty_preferences")
    .select("recommended_difficulty,explanation,sample_count")
    .eq("owner_id", user.id).maybeSingle();
  const { error } = await trusted.from("difficulty_preferences").upsert({
    owner_id: user.id,
    recommended_difficulty: preference?.recommended_difficulty ?? "intermediate",
    override_difficulty: override.data,
    explanation: preference?.explanation ?? "Student-selected difficulty override.",
    sample_count: preference?.sample_count ?? 0,
  }, { onConflict: "owner_id" });
  if (error) return { error: "Could not save the difficulty override." };
  revalidatePath("/analytics");
  return { message: "Difficulty override saved." };
}

export async function completeRepetition(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const id = z.string().uuid().safeParse(formData.get("itemId"));
  const outcome = z.enum(["again", "hard", "good"]).safeParse(String(formData.get("outcome") ?? ""));
  if (!id.success || !outcome.success) return { error: "Review response is invalid." };
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to complete a review." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Supabase trusted operations are unavailable." };
  const { data: authorization, error: authorizationError } = await trusted.rpc("authorize_phase9_repetition", {
    p_owner_id: user.id,
    p_item_id: id.data,
  });
  if (authorizationError) return { error: "Could not authorize the repetition review." };
  if (!authorization?.ok || typeof authorization.requestKey !== "string") {
    return { error: "This repetition item is not currently due for review." };
  }
  const { data, error } = await trusted.rpc("complete_phase9_repetition", {
    p_owner_id: user.id,
    p_item_id: id.data,
    p_outcome: outcome.data,
    p_request_key: authorization.requestKey,
  });
  if (error || !data?.ok) return { error: "Could not update the review." };
  revalidatePath("/analytics");
  return { message: "Review rescheduled." };
}

export async function saveStudyPlan(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const parsed = planSchema.safeParse({
    targetExamDate: String(formData.get("targetExamDate") ?? "") || null,
    dailyMinutes: formData.get("dailyMinutes") ?? 30,
    preferredWeekdays: formData.getAll("preferredWeekday").map((value) => Number(value)),
    prioritySubjectIds: formData.getAll("prioritySubjectId").map(String).filter(Boolean),
    reviewLengthMinutes: formData.get("reviewLengthMinutes") ?? 20,
    timezone: formData.get("timezone") ?? "UTC",
  });
  if (!parsed.success) return { error: "Check the study-plan values and try again." };

  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to save a study plan." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Supabase trusted operations are unavailable." };
  const { data, error } = await trusted.rpc("save_phase9_study_plan", {
    p_owner_id: user.id,
    p_target_exam_date: parsed.data.targetExamDate,
    p_daily_minutes: parsed.data.dailyMinutes,
    p_preferred_weekdays: [...new Set(parsed.data.preferredWeekdays)].sort(),
    p_priority_subject_ids: parsed.data.prioritySubjectIds,
    p_review_length_minutes: parsed.data.reviewLengthMinutes,
    p_timezone: parsed.data.timezone,
  });
  if (error || !data?.ok) return { error: data?.error === "subject_not_owned"
    ? "A selected priority subject is not owned by this account."
    : "Could not save the study plan." };
  const { data: plan } = await supabase.from("study_plans")
    .select("id")
    .eq("owner_id", user.id).maybeSingle();
  if (plan) {
    await supabase.from("study_plan_days").delete()
      .eq("owner_id", user.id).eq("status", "planned");
    const preferred = [...new Set(parsed.data.preferredWeekdays)].sort();
    const rows = Array.from({ length: 14 }, (_, index) => {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + index);
      return date;
    }).filter((date) => preferred.includes(date.getUTCDay())).map((date) => ({
      owner_id: user.id,
      plan_id: plan.id,
      plan_date: date.toISOString().slice(0, 10),
      planned_minutes: Math.max(5, Math.min(parsed.data.dailyMinutes, parsed.data.reviewLengthMinutes)),
      focus: "Coverage review",
      subject_ids: parsed.data.prioritySubjectIds,
      status: "planned",
      adjusted_by_user: false,
    }));
    if (rows.length) {
      const { error: dayError } = await supabase.from("study_plan_days").insert(rows);
      if (dayError) return { error: "The plan was saved, but daily rows could not be created." };
    }
  }
  revalidatePath("/analytics");
  return { message: "Study plan saved." };
}

export async function rescheduleStudyPlanDay(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const planDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(String(formData.get("planDate") ?? ""));
  const nextDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(String(formData.get("nextDate") ?? ""));
  if (!planDate.success || !nextDate.success) return { error: "Choose valid plan dates." };
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to reschedule a study day." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Supabase trusted operations are unavailable." };
  const { data, error } = await trusted.rpc("reschedule_phase9_study_day", {
    p_owner_id: user.id,
    p_plan_date: planDate.data,
    p_next_date: nextDate.data,
  });
  if (error || !data?.ok) return { error: "Could not reschedule the study day." };
  revalidatePath("/analytics");
  return { message: "Study day rescheduled." };
}

export async function completeStudyPlanDay(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const dayId = z.string().uuid().safeParse(formData.get("dayId"));
  if (!dayId.success) return { error: "Study day is invalid." };
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to complete a study day." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const { data, error } = await supabase.from("study_plan_days")
    .update({ status: "completed" })
    .eq("id", dayId.data)
    .eq("owner_id", user.id)
    .in("status", ["planned", "rescheduled"])
    .select("id")
    .maybeSingle();
  if (error) return { error: "Could not complete the study day." };
  if (!data) return { error: "This study day is not currently available to complete." };
  revalidatePath("/analytics");
  return { message: "Study day marked complete." };
}
