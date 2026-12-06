import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarClock, ClipboardCheck, Gauge, Target } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { createDailyStudyPlan, estimateMastery } from "@/lib/analytics/phase9";
import { CompleteStudyPlanDayForm, DifficultyOverrideForm, RepetitionCompletionForm, ReschedulePlanDayForm, StudyPlanForm } from "@/components/analytics/study-plan-form";
import { AnalyticsCharts } from "@/components/analytics/analytics-charts";
import { RatingHistory } from "@/components/rating/rating-history";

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

  const [{ data: profile }, { data: scores }, { data: attempts }, { data: responses }, { data: reviews }, { data: plan }, { data: subjectSummaryRows }, { data: learningEvents }, { data: difficulty }, { data: smartReviews }, { data: planDays }, { data: ownedSubjects }, { data: bloomEvidence }, { data: bloomLevels }, { data: ratingSnapshots }, { data: ratingPolicies }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("assessment_objective_scores").select("answered,is_correct,earned_points,attempt_question_id").eq("owner_id", user.id),
    supabase.from("assessment_attempts").select("id,status,mode_code,started_at").eq("owner_id", user.id).order("started_at", { ascending: false }),
    supabase.from("assessment_responses").select("attempt_question_id,response_payload").eq("owner_id", user.id),
    supabase.from("spaced_repetition_items").select("id,due_at,completed_at").eq("owner_id", user.id).is("completed_at", null),
    supabase.from("study_plans").select("daily_minutes,preferred_weekdays,review_length_minutes,timezone,target_exam_date,priority_subject_ids").eq("owner_id", user.id).maybeSingle(),
    supabase.from("assessment_subject_summaries").select("subject_key,subject_label,blueprint_subject_id,objective_correct_count,objective_incorrect_count,objective_unanswered_count,objective_possible").eq("owner_id", user.id),
    supabase.from("learning_events").select("occurred_at,correct,subject_key,subject_label,event_type").eq("owner_id", user.id).order("occurred_at", { ascending: false }).limit(100),
    supabase.from("difficulty_preferences").select("recommended_difficulty,override_difficulty,explanation,sample_count").eq("owner_id", user.id).maybeSingle(),
    supabase.from("smart_review_recommendations").select("id,subject_label,difficulty,priority_score,reason,status").eq("owner_id", user.id).in("status", ["pending", "started"]).order("priority_score", { ascending: false }).limit(10),
    supabase.from("study_plan_days").select("id,plan_date,planned_minutes,focus,status,subject_ids").eq("owner_id", user.id).order("plan_date").limit(30),
    supabase.from("subjects").select("id,name").eq("owner_id", user.id).eq("archived", false).order("name"),
    supabase.from("bloom_attempt_evidence").select("bloom_level_id,attempted,answered,correct,source_mapping_status").eq("owner_id", user.id),
    supabase.from("bloom_cognitive_levels").select("id,level_code,level_name,level_order").order("level_order"),
    supabase.from("assessment_rating_snapshots").select("id,policy_id,calculated_at,overall_rating,status,complete,subject_evidence").eq("owner_id", user.id).order("calculated_at", {ascending:false}).limit(20),
    supabase.from("rating_policies").select("id,policy_code,version,overall_benchmark,subject_minimum"),
  ]);

  const summariesBySubject = new Map<string, {
    subject_key: string;
    subject_label: string;
    blueprint_subject_id: string | null;
    objective_correct_count: number;
    objective_incorrect_count: number;
    objective_unanswered_count: number;
    objective_possible: number;
  }>();
  for (const summary of subjectSummaryRows ?? []) {
    const current = summariesBySubject.get(summary.subject_key);
    if (current) {
      current.objective_correct_count += summary.objective_correct_count;
      current.objective_incorrect_count += summary.objective_incorrect_count;
      current.objective_unanswered_count += summary.objective_unanswered_count;
      current.objective_possible += summary.objective_possible;
    } else {
      summariesBySubject.set(summary.subject_key, {
        subject_key: summary.subject_key,
        subject_label: summary.subject_label,
        blueprint_subject_id: summary.blueprint_subject_id,
        objective_correct_count: summary.objective_correct_count,
        objective_incorrect_count: summary.objective_incorrect_count,
        objective_unanswered_count: summary.objective_unanswered_count,
        objective_possible: summary.objective_possible,
      });
    }
  }
  const subjectSummaries = [...summariesBySubject.values()];
  const tosCoverage = subjectSummaries;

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
  const historicalEvents = (learningEvents ?? []).filter((event) => event.event_type === "objective_answer");
  const difficultyLabel = difficulty?.override_difficulty ?? difficulty?.recommended_difficulty ?? "intermediate";
  const weakSubjects = subjectSummaries.filter((subject) => {
    const evidence = subject.objective_correct_count + subject.objective_incorrect_count;
    return evidence >= 5 && subject.objective_correct_count / evidence < 0.50;
  });
  const historyByDate = new Map<string, { date: string; correct: number; answered: number }>();
  for (const event of historicalEvents) {
    const date = new Date(event.occurred_at).toISOString().slice(0, 10);
    const entry = historyByDate.get(date) ?? { date, correct: 0, answered: 0 };
    entry.answered += 1;
    if (event.correct) entry.correct += 1;
    historyByDate.set(date, entry);
  }
  const historicalAccuracy = [...historyByDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((entry) => ({
    date: entry.date,
    accuracy: Math.round(entry.correct / entry.answered * 100),
  }));
  const subjectChartData = subjectSummaries.map((subject) => {
    const answered = subject.objective_correct_count + subject.objective_incorrect_count;
    return {
      subject: subject.subject_label,
      accuracy: answered >= 5 ? Math.round(subject.objective_correct_count / answered * 100) : null,
      answered,
    };
  }).filter((item) => item.answered > 0);

  const bloomSummaries = (bloomLevels ?? []).map((level) => {
    const evidence = (bloomEvidence ?? []).filter((row) => row.bloom_level_id === level.id);
    const attempted = evidence.filter((row) => row.attempted).length;
    const answered = evidence.filter((row) => row.answered).length;
    const correct = evidence.filter((row) => row.correct === true).length;
    const incorrect = evidence.filter((row) => row.correct === false).length;
    const unanswered = evidence.filter((row) => row.answered === false).length;
    return {
      levelName: level.level_name,
      attempted,
      answered,
      correct,
      incorrect,
      unanswered,
      accuracy: answered >= 5 ? Math.round(correct / answered * 100) : null,
    };
  });

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-295">
          <header className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Adaptive learning</p>
            <h1 className="mt-2 text-3xl font-semibold text-primary">Learning analytics</h1>
            <p className="mt-2 text-sm text-secondary">Objective practice evidence only. Essay, pending, and mock essay scores are excluded from mastery.</p>
          </header>

          <RatingHistory snapshots={ratingSnapshots ?? []} policies={ratingPolicies ?? []} />

          <section className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Learning summary">
            <Metric icon={Target} label="Objective accuracy" value={accuracy === null ? "Insufficient data" : `${accuracy}%`} detail={attempted ? `${correct} correct of ${attempted} answered` : "No objective answers"} />
            <Metric icon={ClipboardCheck} label="Completed assessments" value={String(completedAttempts.length)} detail="Submitted or expired attempts" />
            <Metric icon={Gauge} label="Mastery" value={mastery.status === "insufficient" ? "Insufficient evidence" : `${mastery.score}% — ${mastery.status}`} detail={mastery.explanation} />
            <Metric icon={CalendarClock} label="Repetition reviews" value={String(upcoming)} detail={`${overdue} overdue`} />
          </section>

          <section className="mt-7 rounded-lg border border-border bg-card p-5" aria-labelledby="bloom-performance-heading">
            <h2 id="bloom-performance-heading" className="text-base font-semibold text-primary">Bloom cognitive-level performance</h2>
            <p className="mt-1 text-xs text-secondary">Objective evidence only. A low recalling score is not the same as weak application or analysis.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {bloomSummaries.map((summary) => <article key={summary.levelName} className="rounded-md border border-border bg-background/30 p-3">
                <p className="text-sm font-semibold text-primary">{summary.levelName}</p>
                <p className="mt-2 text-xs text-secondary">{summary.accuracy === null ? "Insufficient evidence" : `${summary.accuracy}% accuracy`}</p>
                <p className="mt-1 text-[11px] text-secondary">{summary.correct} correct · {summary.incorrect} incorrect · {summary.unanswered} unanswered · {summary.answered} answered</p>
              </article>)}
            </div>
          </section>

          <section className="mt-7 rounded-lg border border-border bg-card p-5">
            <h2 className="text-base font-semibold text-primary">Spaced repetition</h2>
            {(reviews ?? []).length
              ? <ul className="mt-3 grid gap-2">{(reviews ?? []).slice(0, 10).map((review) => <li key={review.id} className="rounded-md border border-border px-3 py-3"><div className="flex items-center justify-between gap-3"><span className="text-sm text-primary">{new Date(review.due_at).toLocaleString()}</span><span className="text-xs text-secondary">{new Date(review.due_at).getTime() < now.getTime() ? "Overdue" : "Upcoming"}</span></div><RepetitionCompletionForm itemId={review.id} /></li>)}</ul>
              : <p className="mt-3 text-sm text-secondary">No scheduled repetition items. Incorrect objective evidence can create them after a finalized assessment.</p>}
          </section>

          <section className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Subject performance</h2>
              <p className="mt-2 text-sm text-secondary">Subject evidence is aggregated only from submitted objective results.</p>
              {subjectSummaries.length ? (
                <ul className="mt-5 grid gap-2">
                  {subjectSummaries.map((subject) => {
                    const evidence = subject.objective_correct_count + subject.objective_incorrect_count;
                    const value = evidence >= 5 ? Math.round(subject.objective_correct_count / evidence * 100) : null;
                    return <li key={subject.subject_key} className="flex items-center justify-between rounded-md border border-border px-3 py-3 text-sm"><span className="text-primary">{subject.subject_label}</span><span className="text-secondary">{value === null ? "Insufficient evidence" : `${value}% · ${evidence} answered`}</span></li>;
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
                subjects: ownedSubjects ?? [],
                prioritySubjectIds: plan?.priority_subject_ids ?? [],
              }}
            />
          </section>

          <section className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Weak areas and difficulty</h2>
              {weakSubjects.length
                ? <ul className="mt-3 grid gap-2">{weakSubjects.map((subject) => <li key={subject.subject_key} className="rounded-md border border-border px-3 py-2 text-sm text-warning">{subject.subject_label}</li>)}</ul>
                : <p className="mt-3 text-sm text-secondary">{attempted < 5 ? "Insufficient objective evidence for weak-area detection." : "No sustained weak area meets the evidence threshold."}</p>}
              <p className="mt-4 text-xs text-secondary">Recommended or selected difficulty: <span className="font-semibold text-primary">{difficultyLabel}</span>. {difficulty?.explanation ?? "Complete at least five objective answers before a recommendation changes."}</p>
              <DifficultyOverrideForm initial={difficulty?.override_difficulty ?? undefined} />
            </article>

            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Smart Review</h2>
              {(smartReviews ?? []).length
                ? <ul className="mt-3 grid gap-2">{(smartReviews ?? []).map((review) => <li key={review.id} className="rounded-md border border-border p-3"><p className="text-sm text-primary">{review.subject_label ?? "Mixed review"} · {review.difficulty}</p><p className="mt-1 text-xs text-secondary">{review.reason}</p><div className="mt-2 flex items-center justify-between gap-2"><p className="text-xs text-highlight">Priority {review.priority_score}</p>                <Link href="/review" className="h-8 rounded-md border border-border px-3 py-1 text-xs font-semibold text-primary">Open Review Studio</Link></div></li>)}</ul>
                : <p className="mt-3 text-sm text-secondary">No Smart Review recommendation is currently available.</p>}
            </article>
          </section>

          <section className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Historical objective evidence</h2>
              {historicalEvents.length
                ? <ul className="mt-3 grid gap-2">{historicalEvents.slice(0, 14).map((event, index) => <li key={`${event.occurred_at}-${index}`} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"><span className="text-primary">{event.subject_label ?? "Unassigned"}</span><span className={event.correct ? "text-success" : "text-error"}>{event.correct ? "Correct" : "Incorrect"} · {new Date(event.occurred_at).toLocaleDateString()}</span></li>)}</ul>
                : <p className="mt-3 text-sm text-secondary">No finalized objective evidence is available yet.</p>}
            </article>
            <article className="rounded-lg border border-border bg-card p-5">
              <h2 className="text-base font-semibold text-primary">Persisted study plan</h2>
              {(planDays ?? []).length
                ? <ul className="mt-3 grid gap-2">{(planDays ?? []).slice(0, 14).map((day) => <li key={day.id} className="rounded-md border border-border px-3 py-2 text-sm"><div className="flex items-center justify-between"><span className="text-primary">{day.plan_date} · {day.focus}</span><span className="text-secondary">{day.planned_minutes} min · {day.status}</span></div><CompleteStudyPlanDayForm dayId={day.id} status={day.status} />{day.status !== "completed" && day.status !== "skipped" ? <ReschedulePlanDayForm planDate={day.plan_date} /> : null}</li>)}</ul>
                : <p className="mt-3 text-sm text-secondary">No persisted study-plan days. Saving a plan does not fabricate daily activity.</p>}
            </article>
          </section>

          <section className="mt-7 rounded-lg border border-border bg-card p-5">
            <h2 className="text-base font-semibold text-primary">PRC subject coverage and performance</h2>
            {tosCoverage.filter((subject) => subject.blueprint_subject_id).length
              ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">{tosCoverage.filter((subject) => subject.blueprint_subject_id).map((subject) => {
                  const answered = subject.objective_correct_count + subject.objective_incorrect_count;
                  return <li key={subject.subject_key} className="rounded-md border border-border p-3"><p className="text-sm text-primary">{subject.subject_label}</p><p className="mt-1 text-xs text-secondary">{answered >= 5 ? `${Math.round(subject.objective_correct_count / answered * 100)}% objective accuracy · ${answered} answered` : "Insufficient objective evidence"}</p></li>;
                })}</ul>
              : <p className="mt-3 text-sm text-secondary">No official PRC subject evidence is available. Coverage is separate from performance.</p>}
          </section>

          <AnalyticsCharts historicalAccuracy={historicalAccuracy} subjectData={subjectChartData} />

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
