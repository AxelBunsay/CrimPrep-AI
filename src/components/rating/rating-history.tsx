import Link from "next/link";
import { z } from "zod";

const evidenceSchema = z.array(z.object({
  subjectName: z.string(),
  subjectPercentage: z.number().nullable(),
  weightedContribution: z.number().nullable(),
  minimumMet: z.boolean().nullable(),
  correctAnswers: z.number(),
  eligibleAnswers: z.number(),
  unansweredAnswers: z.number(),
  incorrectAnswers: z.number().optional(),
  pendingEssays: z.number().optional(),
}));

type Snapshot = { id: string; policy_id: string; calculated_at: string; overall_rating: number | string | null; status: string; complete: boolean; subject_evidence: unknown };
type Policy = { id: string; policy_code: string; version: number; overall_benchmark: number | string; subject_minimum: number | string };

export function RatingHistory({ snapshots, policies }: { snapshots: Snapshot[]; policies: Policy[] }) {
  return <section className="mt-7 rounded-lg border border-border bg-card p-5" aria-label="Assessment practice rating history">
    <h2 className="text-base font-semibold text-primary">Assessment practice rating history</h2>
    <p className="mt-1 text-xs text-secondary">Objective questions only; pending essays are excluded. These simulations are not official PRC results. <Link href="/rating" className="text-highlight underline">Open hypothetical simulator</Link></p>
    {snapshots.length === 0 ? <p className="mt-4 text-sm text-secondary">No saved assessment ratings yet.</p> : <ol className="mt-4 space-y-3">{snapshots.map((snapshot, snapshotIndex) => {
      const parsed = evidenceSchema.safeParse(snapshot.subject_evidence);
      const policy = policies.find((entry) => entry.id === snapshot.policy_id);
      const rating = snapshot.overall_rating === null ? null : Number(snapshot.overall_rating);
      const previous = snapshots.slice(snapshotIndex + 1).find((entry) => entry.policy_id === snapshot.policy_id && entry.overall_rating !== null);
      const change = rating !== null && previous ? rating - Number(previous.overall_rating) : null;
      return <li key={snapshot.id} className="rounded-md border border-border p-3 text-sm text-secondary">
        <p className="font-semibold text-primary">{new Date(snapshot.calculated_at).toLocaleString()} — {rating === null ? "Incomplete subject coverage" : `${rating.toFixed(2)}% simulated rating`}</p>
        <p className="mt-1 text-xs">{policy ? `${policy.policy_code} v${policy.version}` : "Policy unavailable"} · {snapshot.status.replaceAll("_", " ")}</p>
        {change !== null ? <p className="mt-1 text-xs">Change from previous complete rating under this policy: {change >= 0 ? "+" : ""}{change.toFixed(2)} points</p> : null}
        {rating !== null && policy ? <p className="mt-1 text-xs">Overall benchmark gap: {Math.max(0, Number(policy.overall_benchmark) - rating).toFixed(2)} percentage points</p> : null}
        {parsed.success ? <ul className="mt-2 space-y-1">{parsed.data.map((subject, index) => <li key={`${subject.subjectName}-${index}`} className="text-xs">{subject.subjectName}: {subject.subjectPercentage === null ? "No objective evidence" : `${subject.subjectPercentage.toFixed(2)}% · ${(subject.weightedContribution ?? 0).toFixed(2)} weighted points · ${subject.correctAnswers}/${subject.eligibleAnswers} correct, ${subject.incorrectAnswers ?? (subject.eligibleAnswers - subject.correctAnswers - subject.unansweredAnswers)} incorrect, ${subject.unansweredAnswers} unanswered`}{subject.pendingEssays ? ` ? ${subject.pendingEssays} pending or failed essays excluded` : ""}{subject.minimumMet === false && policy ? ` · ${(Number(policy.subject_minimum) - (subject.subjectPercentage ?? 0)).toFixed(2)} points to subject minimum` : ""}</li>)}</ul> : <p className="mt-2 text-xs">Subject evidence unavailable.</p>}
      </li>;
    })}</ol>}
  </section>;
}
