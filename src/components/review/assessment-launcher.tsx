import Link from "next/link";
import { startAssessmentAttempt } from "@/app/actions/assessment";

type AssessmentAttemptSummary = {
  id: string;
  mode_code: "learning" | "exam";
  status: "in_progress" | "submitted" | "expired";
  started_at: string;
  submitted_at: string | null;
};

export function AssessmentLauncher({
  reviewSessionId,
  attempts,
  available,
}: {
  reviewSessionId: string;
  attempts: AssessmentAttemptSummary[];
  available: boolean;
}) {
  if (!available) return null;
  const activeAttempts = attempts.filter((attempt) => attempt.status === "in_progress");
  const completedAttempts = attempts.filter((attempt) => attempt.status !== "in_progress");

  return (
    <section className="mt-6 grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-5" aria-labelledby="assessment-heading">
      <div>
        <h2 id="assessment-heading" className="text-base font-semibold text-primary">Assessment modes</h2>
        <p className="mt-1 text-xs text-secondary">Learning mode reveals feedback after each answer. Exam mode withholds results until submission.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-4 rounded-md border border-border bg-background/40 p-4 sm:p-5" aria-labelledby="learning-mode-heading">
          <div>
            <h3 id="learning-mode-heading" className="text-sm font-semibold text-primary">Learning Mode</h3>
            <p className="mt-1 text-sm text-secondary">Practice with feedback after each answer.</p>
          </div>
          <form action={startAssessmentAttempt} className="mt-auto">
            <input type="hidden" name="reviewSessionId" value={reviewSessionId} />
            <input type="hidden" name="modeCode" value="learning" />
            <button type="submit" className="flex h-11 w-full items-center justify-center rounded-md border border-border px-5 text-sm font-semibold text-primary">Start Learning Mode</button>
          </form>
        </section>
        <section className="flex min-w-0 flex-col gap-4 rounded-md border border-border bg-background/40 p-4 sm:p-5" aria-labelledby="exam-mode-heading">
          <div>
            <h3 id="exam-mode-heading" className="text-sm font-semibold text-primary">Exam Mode</h3>
            <p className="mt-1 text-sm text-secondary">Complete the assessment without seeing results until submission.</p>
          </div>
          <form action={startAssessmentAttempt} className="mt-auto grid gap-3 pt-1">
            <input type="hidden" name="reviewSessionId" value={reviewSessionId} />
            <input type="hidden" name="modeCode" value="exam" />
            <label htmlFor="assessment-duration" className="grid gap-1.5 text-sm text-secondary">Duration
              <select id="assessment-duration" name="durationMinutes" defaultValue="30" className="h-11 w-full min-w-0 rounded-md border border-border bg-background px-3 text-sm text-primary">
                {[1, 15, 30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} {minutes === 1 ? "minute" : "minutes"}</option>)}
              </select>
            </label>
            <button type="submit" className="flex h-11 w-full items-center justify-center rounded-md bg-accent px-5 text-sm font-semibold text-primary">Start Exam Mode</button>
          </form>
        </section>
      </div>
      {activeAttempts.length ? <div className="border-t border-border pt-3">
        <h3 className="text-sm font-semibold text-primary">Resume an attempt</h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {activeAttempts.map((attempt) => <li key={attempt.id}>
            <Link href={`/assessments/${attempt.id}`} className="flex h-10 items-center justify-between rounded-md border border-border px-3 text-sm text-highlight hover:bg-background/50">
              <span>{attempt.mode_code === "learning" ? "Learning Mode" : "Exam Mode"}</span><span>Resume</span>
            </Link>
          </li>)}
        </ul>
      </div> : null}
      {completedAttempts.length ? <div className="border-t border-border pt-3">
        <h3 className="text-sm font-semibold text-primary">Previous results</h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {completedAttempts.map((attempt) => <li key={attempt.id}>
            <Link href={`/assessments/${attempt.id}/results`} className="flex h-10 items-center justify-between rounded-md border border-border px-3 text-sm text-secondary hover:bg-background/50">
              <span>{attempt.mode_code === "learning" ? "Learning Mode" : "Exam Mode"} · {attempt.status}</span><span className="text-highlight">View results</span>
            </Link>
          </li>)}
        </ul>
      </div> : null}
    </section>
  );
}