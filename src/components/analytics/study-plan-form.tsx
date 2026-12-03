"use client";

import { useActionState } from "react";
import { saveStudyPlan, saveDifficultyOverride, rescheduleStudyPlanDay, completeStudyPlanDay, completeRepetition, type AnalyticsActionState } from "@/app/actions/analytics";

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
  subjects?: Array<{ id: string; name: string }>;
  prioritySubjectIds?: string[];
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
      {initial.subjects?.length ? (
        <fieldset className="grid gap-2">
          <legend className="text-xs text-secondary">Priority subjects</legend>
          <div className="flex flex-wrap gap-2">{initial.subjects.map((subject) => <label key={subject.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-primary"><input type="checkbox" name="prioritySubjectId" value={subject.id} defaultChecked={initial.prioritySubjectIds?.includes(subject.id)} />{subject.name}</label>)}</div>
        </fieldset>
      ) : null}
      <div className="flex items-center gap-3"><button type="submit" disabled={pending} className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-primary disabled:opacity-50">{pending ? "Saving…" : "Save study plan"}</button>{state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}{state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}</div>
    </form>
  );
}

export function DifficultyOverrideForm({ initial }: { initial?: "easy" | "intermediate" | "hard" }) {
  const [state, action, pending] = useActionState(saveDifficultyOverride, undefined as AnalyticsActionState);
  return (
    <form action={action} className="mt-4 flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-secondary">Difficulty override
        <select name="difficulty" defaultValue={initial ?? "intermediate"} className="h-9 rounded-md border border-border bg-background px-3 text-sm text-primary">
          <option value="easy">Easy</option>
          <option value="intermediate">Intermediate</option>
          <option value="hard">Hard</option>
        </select>
      </label>
      <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-primary">{pending ? "Saving…" : "Save override"}</button>
      {state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}
      {state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}
    </form>
  );
}

export function ReschedulePlanDayForm({ planDate }: { planDate: string }) {
  const [state, action, pending] = useActionState(rescheduleStudyPlanDay, undefined as AnalyticsActionState);
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="planDate" value={planDate} />
      <label className="grid gap-1 text-xs text-secondary">New date<input name="nextDate" type="date" required className="h-9 rounded-md border border-border bg-background px-2 text-xs text-primary" /></label>
      <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-xs text-primary">{pending ? "Rescheduling…" : "Reschedule"}</button>
      {state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}
      {state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}
    </form>
  );
}

export function CompleteStudyPlanDayForm({ dayId, status }: { dayId: string; status: string }) {
  const [state, action, pending] = useActionState(completeStudyPlanDay, undefined as AnalyticsActionState);
  if (status === "completed" || status === "skipped") {
    return <p className="mt-2 text-xs text-secondary">{status === "completed" ? "Completed" : "Skipped"}</p>;
  }
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="dayId" value={dayId} />
      <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-xs text-primary">{pending ? "Completing…" : "Mark complete"}</button>
      {state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}
      {state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}
    </form>
  );
}

export function RepetitionCompletionForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState(completeRepetition, undefined as AnalyticsActionState);
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="itemId" value={itemId} />
      <label className="grid gap-1 text-xs text-secondary">Recall
        <select name="outcome" className="h-9 rounded-md border border-border bg-background px-2 text-xs text-primary">
          <option value="again">Again</option>
          <option value="hard">Hard</option>
          <option value="good">Good</option>
        </select>
      </label>
      <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-xs text-primary">{pending ? "Saving…" : "Complete review"}</button>
      {state?.message ? <p role="status" className="text-xs text-success">{state.message}</p> : null}
      {state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}
    </form>
  );
}
