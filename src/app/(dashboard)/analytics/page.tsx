import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarClock, ClipboardCheck, Gauge, Target } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { createDailyStudyPlan, estimateMastery } from "@/lib/analytics/phase9";
import { StudyPlanForm } from "@/components/analytics/study-plan-form";

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading learning analytics...</p></main>}>
      <AnalyticsContent />
    </Suspense>
  );
}

async function AnalyticsContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");

  const [{ data: profile }, { data: scores }, { data: attempts }, { data: responses }, { data: reviews }, { data: plan }, { data: subjectSummaries }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("assessment_objective_scores").select("answered,is_correct,earned_points,attempt_question_id").eq("owner_id", user.id),
    supabase.from("assessment_attempts").select("id,status,mode_code,started_at").eq("owner_id", user.id).order("started_at", { ascending: false }),
    supabase.from("assessment_responses").select("attempt_question_id,response_payload").eq("owner_id", user.id),
    supabase.from("spaced_repetition_items").select("id,due_at,completed_at").eq("owner_id", user.id).is("completed_at", null),
    supabase.from("study_plans").select("daily_minutes,preferred_weekdays,review_length_minutes,timezone,target_exam_date").eq("owner_id", user.id).maybeSingle(),
    supabase.from("assessment_subject_summaries").select("subject_label,objective_correct_count,objective_incorrect_count,objective_unanswered_count,objective_possible").eq("owner_id", user.id),
  ]);

  const objectiveRows = (scores ?? []).filter((row) => row.answered);
  const correct = objectiveRows.filter((row) => row.is_correct).length;
  const unanswered = (responses ?? []).filter((row) => row.response_payload === null).length;
  const attempted = objectiveRows.length;
  const incorrect = objectiveRows.filter((row) => row.is_correct === false).length;
  const accuracy = attempted ? Math.round(correct / attempted * 100) : null;
  const completedAttempts = (attempts ?? []).filter((row) => row.status !== "in_progress");
  const mastery = estimateMastery({
    attempted,
    correct,
    recentCorrect: objectiveRows.slice(-10).filter((row) => row.is_correct).length,
    recentAttempts: objectiveRows.slice(-10).length,
    repeatedMistakes: 0,
    reviewCount: (reviews ?? []).length,
    averageDifficulty: 1,
    declining: false,
  });
  const now = new Date();
  const overdue = (reviews ?? []).filter((row) => new Date(row.due_at).getTime() < now.getTime()).length;
  const upcoming = (reviews ?? []).length - overdue;
  const planRows = plan ? createDailyStudyPlan({
    timezone: plan.timezone,
    targetDate: plan.target_exam_date,
    dailyMinutes: plan.daily_minutes,
    preferredWeekdays: plan.preferred_weekdays,
    prioritySubjectIds: [],
    reviewLengthMinutes: plan.review_length_minutes,
    weakSubjects: [],
    overdueCount: overdue,
  }, now, 14) : [];
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-295">
          <header className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Adaptive learning</p>
            <h1 className="mt-2 text-3xl font-semibold text-primary">Learning analytics</h1>
            <p className="mt-2 text-sm text-secondary">Objective practice evidence only. Essay, pending, and mock essay scores are excluded from mastery.</p>
          </header>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Learning summary">
            <Metric icon={Target} label="Objective accuracy" value={accuracy === null ? "Insufficient data" : `${accuracy}%`} detail={attempted ? `${correct} correct of ${attempted} answered` : "No objective answers"} />
            <Metric icon={ClipboardCheck} label="Completed assessments" value={String(completedAttempts.length)} detail="Submitted or expired attempts" />
            <Metric icon={Gauge} label="Mastery" value={mastery.status === "insufficient" ? "Insufficient evidence" : `${mastery.score}% — ${mastery.status}`} detail={mastery.explanation} />
            <Metric icon={CalendarClock} label="Repetition reviews" value={String(upcoming)} detail={`${overdue} overdue`} />
          </section>

          <section className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Subject performance</h2>
              <p className="mt-2 text-sm text-secondary">Subject evidence is aggregated only from submitted objective results.</p>
              {(subjectSummaries ?? []).length ? (
                <ul className="mt-5 grid gap-2">
                  {(subjectSummaries ?? []).map((subject) => {
                    const evidence = subject.objective_correct_count + subject.objective_incorrect_count;
                    const value = evidence >= 5 ? Math.round(subject.objective_correct_count / evidence * 100) : null;
                    return <li key={subject.subject_label} className="flex items-center justify-between rounded-md border border-border px-3 py-3 text-sm"><span className="text-primary">{subject.subject_label}</span><span className="text-secondary">{value === null ? "Insufficient evidence" : `${value}% · ${evidence} answered`}</span></li>;
                  })}
                </ul>
              ) : (
                <div className="mt-5 grid min-h-40 place-items-center rounded-md border border-dashed border-border text-center">
                  <div><Gauge className="mx-auto text-secondary" size={24} /><p className="mt-3 text-sm font-medium text-primary">No subject evidence yet</p><p className="mt-1 text-xs text-secondary">Missing accuracy is not displayed as zero performance.</p></div>
                </div>
              )}
            </article>
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Study consistency</h2>
              <p className="mt-2 text-sm text-secondary">Questions answered: {attempted}. Unanswered: {unanswered}. Incorrect: {incorrect}.</p>
              {planRows.length ? <ul className="mt-4 grid gap-2">{planRows.slice(0, 7).map((day) => <li key={day.date} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"><span className="text-primary">{day.date} · {day.focus}</span><span className="text-secondary">{day.minutes} min</span></li>)}</ul> :
                <p className="mt-5 rounded-md border border-dashed border-border p-5 text-sm text-secondary">Configure a study plan to generate a manageable schedule.</p>}
            </article>
          </section>

          <section className="mt-7">
            <StudyPlanForm
              initial={{
                targetExamDate: plan?.target_exam_date ?? "",
                dailyMinutes: plan?.daily_minutes ?? 30,
                preferredWeekdays: plan?.preferred_weekdays ?? [1, 2, 3, 4, 5],
                reviewLengthMinutes: plan?.review_length_minutes ?? 20,
                timezone: plan?.timezone ?? "UTC",
              }}
            />
          </section>

          <section className="mt-7 rounded-lg border border-border bg-background/40 p-5" aria-labelledby="readiness-heading">
            <h2 id="readiness-heading" className="text-base font-semibold text-primary">Practice readiness</h2>
            <p className="mt-2 text-sm text-secondary">Coverage and performance are separate evidence signals. This overview does not predict or guarantee licensure examination outcomes.</p>
          </section>
        </div>
      </main>
    </AppShell>
  );
}

function Metric({ icon: Icon, label, value, detail }: { icon: typeof Target; label: string; value: string; detail: string }) {
  return (
    <article className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs text-secondary">{label}</p><p className="mt-2 text-xl font-semibold text-primary">{value}</p></div><Icon className="text-highlight" size={20} /></div>
      <p className="mt-3 text-xs leading-5 text-secondary">{detail}</p>
    </article>
  );
}
