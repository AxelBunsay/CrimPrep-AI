"use client";

import { useActionState } from "react";
import { evaluatePendingEssays, recordMistakeReview, type AssessmentActionState } from "@/app/actions/assessment";

export type AssessmentResultQuestion = {
  id: string;
  questionOrder: number;
  questionType: string;
  questionPayload: Record<string, unknown>;
  subjectLabel: string;
  possiblePoints: number;
  responsePayload: unknown;
  isFlagged: boolean;
  objectiveScore: {
    answered: boolean;
    isCorrect: boolean | null;
    earnedPoints: number;
    possiblePoints: number;
    correctAnswer: unknown;
    explanation: string | null;
    acceptedAlternatives: unknown;
  } | null;
  essayEvaluation: {
    status: string;
    score: number | null;
    possiblePoints: number;
    rubricResults: Record<string, unknown> | null;
    feedback: string | null;
    evaluatorKind: string | null;
  } | null;
  mistakeReviewCount: number;
};

type AssessmentSummary = {
  objective_correct_count: number;
  objective_incorrect_count: number;
  objective_unanswered_count: number;
  objective_score: number;
  objective_possible: number;
  essay_score: number | null;
  essay_possible: number;
  essay_pending_count: number;
  essay_unanswered_count: number;
  overall_score: number | null;
  completion_seconds: number;
} | null;

export function AssessmentResults({ attempt, summary, questions, subjects }: {
  attempt: { id: string; mode_code: string; submission_reason: string | null; submitted_at: string | null; sessionTitle: string };
  summary: AssessmentSummary;
  questions: AssessmentResultQuestion[];
  subjects: Array<{
    subject_label: string;
    objective_correct_count: number;
    objective_incorrect_count: number;
    objective_unanswered_count: number;
    objective_score: number;
    objective_possible: number;
    essay_score: number | null;
    essay_possible: number;
    essay_pending_count: number;
    essay_unanswered_count: number;
  }>;
}) {
  const objectiveQuestions = questions.filter((question) => question.questionType !== "essay");
  const essayQuestions = questions.filter((question) => question.questionType === "essay");
  const pendingEssays = summary?.essay_pending_count ?? essayQuestions.filter((question) => question.essayEvaluation?.status === "pending" || question.essayEvaluation?.status === "failed").length;

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:py-8">
      <header className="grid gap-2 border-b border-border pb-5 sm:flex sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-highlight">Assessment results</p><h1 className="mt-1 text-2xl font-semibold text-primary">{attempt.sessionTitle}</h1>
          <p className="mt-1 text-sm text-secondary">{attempt.mode_code === "learning" ? "Learning Mode" : "Exam Mode"} · {attempt.submission_reason === "time_expired" ? "Automatically submitted at the deadline" : "Submitted"}</p></div>
        <p className="text-sm text-secondary">Completed in {formatDuration(summary?.completion_seconds ?? 0)}</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Assessment summary">
        <Summary label="Overall score" value={summary?.overall_score === null || summary?.overall_score === undefined
          ? pendingEssays ? "Essay evaluation pending" : "Not available"
          : `${summary.overall_score}%`} />
        <Summary label="Objective score" value={`${summary?.objective_score ?? 0} / ${summary?.objective_possible ?? 0}`} />
        <Summary label="Correct / incorrect" value={`${summary?.objective_correct_count ?? 0} / ${summary?.objective_incorrect_count ?? 0}`} />
        <Summary label="Unanswered" value={String(summary?.objective_unanswered_count ?? 0)} />
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Objective and essay results">
        <Summary label="Objective questions" value={String(objectiveQuestions.length)} />
        <Summary label="Essay prompts" value={String(essayQuestions.length)} />
        <Summary label="Pending essay evaluations" value={String(pendingEssays)} />
        <Summary label="Unanswered essays" value={String(summary?.essay_unanswered_count ?? essayQuestions.filter((question) => question.essayEvaluation?.status === "unanswered").length)} />
      </section>

      <section className="grid gap-3" aria-labelledby="subject-results-heading">
        <div><h2 id="subject-results-heading" className="text-base font-semibold text-primary">Subject-level performance</h2>
          <p className="mt-1 text-xs text-secondary">Practice results only. Pending essay evaluations are excluded from overall scores.</p></div>
        {subjects.length ? <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-card text-xs uppercase text-secondary"><tr><th className="px-3 py-2">Subject</th><th className="px-3 py-2">Correct</th><th className="px-3 py-2">Incorrect</th><th className="px-3 py-2">Unanswered</th><th className="px-3 py-2">Objective score</th><th className="px-3 py-2">Essay</th></tr></thead>
          <tbody className="divide-y divide-border">{subjects.map((subject) => <tr key={subject.subject_label}>
            <th scope="row" className="px-3 py-3 font-medium text-primary">{subject.subject_label}</th>
            <td className="px-3 py-3 text-secondary">{subject.objective_correct_count}</td>
            <td className="px-3 py-3 text-secondary">{subject.objective_incorrect_count}</td>
            <td className="px-3 py-3 text-secondary">{subject.objective_unanswered_count}</td>
            <td className="px-3 py-3 text-secondary">{subject.objective_score} / {subject.objective_possible}</td>
            <td className="px-3 py-3 text-secondary">{subject.essay_pending_count ? "Pending" : subject.essay_unanswered_count ? `${subject.essay_unanswered_count} unanswered` : `${subject.essay_score ?? 0} / ${subject.essay_possible}`}</td>
          </tr>)}</tbody>
        </table></div> : <p className="text-sm text-secondary">No subject-level results are available.</p>}
      </section>

      <section className="grid gap-3" aria-labelledby="question-results-heading">
        <h2 id="question-results-heading" className="text-base font-semibold text-primary">Question results</h2>
        {questions.map((question) => {
          const prompt = String(question.questionPayload.question ?? question.questionPayload.prompt ?? "Assessment question");
          const isEssay = question.questionType === "essay";
          return <article key={question.id} className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-highlight">{question.subjectLabel} · Question {question.questionOrder}</p><h3 className="mt-1 text-sm font-semibold text-primary">{prompt}</h3></div>
              {question.isFlagged ? <span className="text-xs font-medium text-warning">Flagged for review</span> : null}
              {isEssay ? <span className="text-xs font-medium text-secondary">Essay · {question.essayEvaluation?.status ?? "Pending"}</span>
                : <span className={`text-xs font-semibold ${question.objectiveScore?.isCorrect ? "text-success" : question.objectiveScore?.answered ? "text-error" : "text-warning"}`}>
                  {!question.objectiveScore?.answered ? "Unanswered" : question.objectiveScore.isCorrect ? "Correct" : "Incorrect"}
                </span>}
            </div>
            <p className="text-sm text-secondary">Your response: {formatResponse(question.responsePayload)}</p>
            {isEssay ? <EssayFeedback attemptId={attempt.id} question={question} /> : <>
              <p className="text-sm text-primary">Correct answer: {formatResponse(question.objectiveScore?.correctAnswer)}</p>
              {question.objectiveScore?.explanation ? <p className="text-sm leading-6 text-secondary">{question.objectiveScore.explanation}</p> : null}
              {question.objectiveScore?.isCorrect === false ? <form action={recordMistakeReview}>
                <input type="hidden" name="attemptId" value={attempt.id} /><input type="hidden" name="attemptQuestionId" value={question.id} />
                <button type="submit" className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-highlight">Add to mistake review</button>
                {question.mistakeReviewCount ? <span className="ml-2 text-xs text-secondary">Mistake review entries: {question.mistakeReviewCount}</span> : null}
              </form> : null}
            </>}
          </article>;
        })}
      </section>
      <p className="rounded-md border border-warning/30 bg-warning/5 p-3 text-xs text-secondary">Essay feedback, when available, is educational practice feedback and is not official PRC grading.</p>
    </main>
  );
}

function EssayFeedback({ attemptId, question }: { attemptId: string; question: AssessmentResultQuestion }) {
  const [state, action, pending] = useActionState(evaluatePendingEssays, undefined as AssessmentActionState);
  const evaluation = question.essayEvaluation;
  if (!evaluation) return <p className="text-sm text-warning">Essay evaluation is pending.</p>;
  if (evaluation.status === "pending" || evaluation.status === "failed") return <div className="grid gap-2">
    <p className="text-sm text-warning">Evaluation pending; no zero score has been assigned.</p>
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="attemptId" value={attemptId} /><input type="hidden" name="attemptQuestionId" value={question.id} />
      <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-primary disabled:opacity-50">{pending ? "Evaluating…" : "Request available practice feedback"}</button>
      {state?.message ? <p role="status" className="text-xs text-secondary">{state.message}</p> : null}
      {state?.error ? <p role="alert" className="text-xs text-error">{state.error}</p> : null}
    </form>
  </div>;
  if (evaluation.status === "unanswered") return <p className="text-sm text-warning">No essay response was submitted; this prompt remains unscored.</p>;
  const rubric = evaluation.rubricResults ?? {};
  return <div className="grid gap-2 rounded-md border border-border bg-background/50 p-3">
    <p className="text-sm font-semibold text-primary">Practice feedback: {evaluation.score} / {evaluation.possiblePoints}</p>
    <p className="text-sm leading-6 text-secondary">{evaluation.feedback}</p>
    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-secondary">
      {Object.entries(rubric).flatMap(([label, value]) => typeof value === "number"
        ? [<div key={label} className="flex gap-1"><dt className="capitalize">{label.replaceAll("_", " ")}:</dt><dd>{value}</dd></div>]
        : [])}
    </dl>
    <p className="text-xs text-warning">{evaluation.evaluatorKind === "deterministic_mock" ? "Deterministic test mock; factual accuracy is not verified." : "AI-assisted practice evaluation; not official PRC grading."}</p>
  </div>;
}

function Summary({ label, value }: { label: string; value: string }) {
  return <article className="rounded-lg border border-border bg-card p-4"><p className="text-xs text-secondary">{label}</p><p className="mt-2 text-xl font-semibold tabular-nums text-primary">{value}</p></article>;
}

function formatResponse(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join("; ");
  if (typeof value === "string" && value.trim()) return value;
  return "No response";
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}m ${remaining}s`;
}