"use client";

import { useActionState } from "react";
import { saveStudyPlan, type AnalyticsActionState } from "@/app/actions/analytics";

const weekdays = [
  ["Sunday", 0], ["Monday", 1], ["Tuesday", 2], ["Wednesday", 3],
  ["Thursday", 4], ["Friday", 5], ["Saturday", 6],
] as const;

export function StudyPlanForm({ initial }: { initial: {
  targetExamDate: string;
  dailyMinutes: number;
  preferredWeekdays: number[];
  reviewLengthMinutes: number;
  timezone: string;
} }) {
  const [state, action, pending] = useActionState(saveStudyPlan, undefined as AnalyticsActionState);
  return (
    <form action={action} className="grid gap-4 rounded-lg border border-border bg-card p-5">
      <div><h2 className="text-base font-semibold text-primary">Personal study plan</h2><p className="mt-1 text-xs text-secondary">Limits are capped at 240 minutes per day. Missed days can be rescheduled without penalty.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-2 text-xs text-secondary">Target examination date<input name="targetExamDate" type="date" defaultValue={initial.targetExamDate} className="h-10 rounded-md border border-border bg-background px-3 text-sm text-primary" /></label>
        <label className="grid gap-2 text-xs text-secondary">Daily study time<input name="dailyMinutes" type="number" min="10" max="240" defaultValue={initial.dailyMinutes} className="h-10 rounded-md border border-border bg-background px-3 text-sm text-primary" /></label>
        <label className="grid gap-2 text-xs text-secondary">Preferred review length<input name="reviewLengthMinutes" type="number" min="5" max="240" defaultValue={initial.reviewLengthMinutes} className="h-10 rounded-md border border-border bg-background px-3 text-sm text-primary" /></label>
        <label className="grid gap-2 text-xs text-secondary">Timezone<input name="timezone" defaultValue={initial.timezone} maxLength={100} className="h-10 rounded-md border border-border bg-background px-3 text-sm text-primary" /></label>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-xs text-secondary">Preferred study days</legend>
        <div className="flex flex-wrap gap-2">{weekdays.map(([label, value]) => <label key={value} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-primary"><input type="checkbox" name="preferredWeekday" value={value} defaultChecked={initial.preferredWeekdays.includes(value)} />{label}</label>)}</div>
      </fieldset>
      <div className="flex items-center gap-3"><button type="submit" disabled={pending} className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-primary disabled:opacity-50">{pending ? "Saving…" : "Save study plan"}</button>{state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}{state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}</div>
    </form>
  );
}
