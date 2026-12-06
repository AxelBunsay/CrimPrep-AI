"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createTrustedServerClient } from "@/lib/supabase/server";
export async function startMockExamination(form: FormData): Promise<void> {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const input = z.object({ count: z.coerce.number().int().min(1).max(180), minutes: z.coerce.number().int().min(1).max(360), subject: z.union([z.string().uuid(), z.literal("")]) }).safeParse({ count: form.get("count"), minutes: form.get("minutes"), subject: form.get("subject") ?? "" });
  if (!input.success) redirect("/mock-exams?error=invalid_configuration");
  const trusted = createTrustedServerClient();
  if (!trusted) redirect("/mock-exams?error=unavailable");
  const { data, error } = await trusted.rpc("create_mock_examination", { p_owner: user.id, p_count: input.data.count, p_minutes: input.data.minutes, p_subject: input.data.subject || null });
  if (error || !data?.ok) redirect(`/mock-exams?error=${encodeURIComponent(data?.error ?? "creation_failed")}`);
  redirect(`/assessments/${data.attemptId}`);
}
