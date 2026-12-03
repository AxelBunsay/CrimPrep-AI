"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

const planSchema = z.object({
  targetExamDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dailyMinutes: z.coerce.number().int().min(10).max(240),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  reviewLengthMinutes: z.coerce.number().int().min(5).max(240),
  timezone: z.string().trim().min(1).max(100),
});

export type AnalyticsActionState = { error?: string; message?: string } | undefined;

export async function saveStudyPlan(_state: AnalyticsActionState, formData: FormData): Promise<AnalyticsActionState> {
  const parsed = planSchema.safeParse({
    targetExamDate: String(formData.get("targetExamDate") ?? "") || null,
    dailyMinutes: formData.get("dailyMinutes") ?? 30,
    preferredWeekdays: formData.getAll("preferredWeekday").map((value) => Number(value)),
    reviewLengthMinutes: formData.get("reviewLengthMinutes") ?? 20,
    timezone: formData.get("timezone") ?? "UTC",
  });
  if (!parsed.success) return { error: "Check the study-plan values and try again." };

  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to save a study plan." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is unavailable." };
  const { error } = await supabase.from("study_plans").upsert({
    owner_id: user.id,
    target_exam_date: parsed.data.targetExamDate,
    daily_minutes: parsed.data.dailyMinutes,
    preferred_weekdays: [...new Set(parsed.data.preferredWeekdays)].sort(),
    review_length_minutes: parsed.data.reviewLengthMinutes,
    timezone: parsed.data.timezone,
  }, { onConflict: "owner_id" });
  if (error) return { error: "Could not save the study plan." };
  revalidatePath("/analytics");
  return { message: "Study plan saved." };
}
