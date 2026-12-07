"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { loadAdaptiveForOwner } from "@/lib/analytics/adaptive-context";
import { generateAdaptiveWeek, planPreferencesSchema, localDate } from "@/lib/analytics/adaptive";
import { practiceLesson } from "@/app/actions/learning";
import { createMistakeRetry } from "@/app/actions/mistakes";
export async function regenerateAdaptivePlan(form: FormData) {
    const user = await getAuthenticatedUser();
    if (!user)
        redirect("/login");
    const parsed = planPreferencesSchema.safeParse({ dailyMinutes: form.get("dailyMinutes"), sessionMinutes: form.get("sessionMinutes"), weekdays: form.getAll("weekday").map(Number), timezone: form.get("timezone") });
    const expected = z.coerce.number().int().min(0).safeParse(form.get("revision"));
    if (!parsed.success || !expected.success)
        redirect("/adaptive?error=invalid_preferences");
    const ctx = await loadAdaptiveForOwner(user.id), today = localDate(ctx.bundle.asOf, parsed.data.timezone);
    const reserved = ctx.bundle.items.filter(i => (i.status === "completed" || i.status === "postponed") && i.scheduled_on >= today).map(i => ({ date: i.scheduled_on, minutes: i.minutes, key: i.activity.key }));
    const items = generateAdaptiveWeek(ctx.activities, parsed.data, ctx.bundle.asOf, reserved);
    const { data, error } = await ctx.trusted.rpc("mutate_adaptive_plan", { p_owner: user.id, p_expected: expected.data, p_action: "generate", p_preferences: parsed.data, p_items: items });
    if (error || !data?.ok)
        redirect(`/adaptive?error=${data?.error === "stale_plan" ? "stale_plan" : "plan_requirements"}`);
    revalidatePath("/adaptive");
    revalidatePath("/analytics");
    redirect("/adaptive?saved=plan");
}
export async function updateAdaptiveActivity(form: FormData) {
    const user = await getAuthenticatedUser();
    if (!user)
        redirect("/login");
    const parsed = z.object({ id: z.string().uuid(), revision: z.coerce.number().int().min(0), action: z.enum(["complete", "skip", "postpone", "reschedule"]), date: z.iso.date().optional(), minutes: z.coerce.number().int().min(5).max(60).optional() }).safeParse({ id: form.get("id"), revision: form.get("revision"), action: form.get("action"), date: form.get("date") || undefined, minutes: form.get("minutes") || undefined });
    if (!parsed.success)
        redirect("/adaptive?error=invalid_activity");
    const p = parsed.data, ctx = await loadAdaptiveForOwner(user.id);
    // Do not let completion use rescheduling fields supplied by the browser.
    const moving = p.action === "postpone" || p.action === "reschedule";
    const { data, error } = await ctx.trusted.rpc("mutate_adaptive_plan", { p_owner: user.id, p_expected: p.revision, p_action: p.action, p_item: p.id, p_date: moving ? p.date : null, p_minutes: moving ? p.minutes : null });
    if (error || !data?.ok)
        redirect(`/adaptive?error=${data?.error === "stale_plan" ? "stale_plan" : "plan_requirements"}`);
    revalidatePath("/adaptive");
    redirect("/adaptive?saved=activity");
}
export async function startAdaptivePractice(form: FormData) {
    const user = await getAuthenticatedUser();
    if (!user)
        redirect("/login");
    const parsed = z.object({ id: z.string().uuid(), kind: z.enum(["lesson", "mistake"]) }).safeParse({ id: form.get("id"), kind: form.get("kind") });
    if (!parsed.success)
        redirect("/adaptive?error=invalid_resource");
    const ctx = await loadAdaptiveForOwner(user.id);
    const allowed = parsed.data.kind === "lesson" ? ctx.bundle.lessons.some(l => l.id === parsed.data.id) : ctx.analysis.evidence.some(e => e.id === parsed.data.id && e.outcome === "incorrect");
    if (!allowed)
        redirect("/adaptive?error=resource_unavailable");
    const result = parsed.data.kind === "lesson" ? await practiceLesson(parsed.data.id) : await createMistakeRetry(parsed.data.id);
    if (result.error || !result.sessionId)
        redirect("/adaptive?error=practice_unavailable");
    redirect(`/review/${result.sessionId}`);
}
