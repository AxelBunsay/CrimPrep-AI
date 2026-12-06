import { z } from "zod";

export const QA_VERSION = "structural-v1";
export const sourceSchema = z.object({
  title: z.string().trim().min(3), url: z.string().url().refine(v => v.startsWith("https://")),
  locator: z.string().trim().min(3), revisionDate: z.iso.date().nullable(),
  verificationStatus: z.enum(["verified", "unverified"]),
});
export const qualityQuestionSchema = z.object({
  type: z.enum(["multiple_choice", "true_false", "multiple_response", "identification"]),
  prompt: z.string().trim().min(15).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).max(8).default([]),
  answer: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
  explanation: z.string().trim().min(30).max(4000),
  subjectId: z.string().uuid(), competencyId: z.string().uuid(), bloomLevelId: z.string().uuid(),
  difficulty: z.enum(["easy", "moderate", "difficult", "unclassified"]),
  difficultyBasis: z.enum(["author_estimated", "unclassified"]),
  sources: z.array(sourceSchema).min(1),
});
export type QualityQuestion = z.infer<typeof qualityQuestionSchema>;
export type QualityIssue = { code: string; severity: "error" | "review"; detail: string };
export type QualityPeer = { id: string; question: unknown; state?: string };

export function normalizeQuestionText(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}
export function contentIdentity(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const q = input as Record<string, unknown>;
  if (typeof q.prompt !== "string" || typeof q.type !== "string") return null;
  const options = Array.isArray(q.options) ? q.options.filter((s): s is string => typeof s === "string").map(normalizeQuestionText).sort() : [];
  return JSON.stringify([q.type, normalizeQuestionText(q.prompt), options]);
}
export function answerIdentity(input: unknown) {
  const answer = (input as { answer?: unknown })?.answer;
  return JSON.stringify((Array.isArray(answer) ? answer : [answer]).map(v => normalizeQuestionText(String(v ?? ""))).sort());
}
export function nearDuplicateScore(left: string, right: string): number {
  const tokens = (s: string) => new Set(normalizeQuestionText(s).match(/[\p{L}\p{N}]+/gu) ?? []);
  const a = tokens(left), b = tokens(right);
  if (a.size < 5 || b.size < 5) return 0;
  const common = [...a].filter(t => b.has(t)).length;
  return common / (a.size + b.size - common);
}
export function validateQualityQuestion(input: unknown, peers: QualityPeer[] = []) {
  const parsed = qualityQuestionSchema.safeParse(input);
  const issues: QualityIssue[] = [];
  const add = (code: string, detail: string, severity: QualityIssue["severity"] = "error") => issues.push({ code, detail, severity });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) add("invalid_" + String(issue.path[0] ?? "structure"), issue.message);
  } else {
    const q = parsed.data;
    const options = q.options.map(normalizeQuestionText);
    const answers = (Array.isArray(q.answer) ? q.answer : [q.answer]).map(normalizeQuestionText);
    if (new Set(options).size !== options.length) add("duplicate_options", "Answer options must be distinct after normalization.");
    if (new Set(answers).size !== answers.length) add("duplicate_answers", "The answer set contains duplicate values.");
    if (q.type !== "identification") {
      if (options.length < 2) add("incomplete_options", "At least two answer options are required.");
      if (answers.some(a => !options.includes(a))) add("answer_not_in_options", "Each answer must match an available option.");
    }
    if (q.type !== "multiple_response" && answers.length !== 1) add("multiple_single_answers", "Single-answer questions must store exactly one answer; defensibility still needs academic review.");
    if (q.type === "true_false" && (options.length !== 2 || !options.includes("true") || !options.includes("false"))) add("invalid_boolean_options", "True/false options must be True and False.");
    if (q.type === "identification" && options.length) add("unexpected_options", "Identification questions must not carry option lists.");
    if (q.sources.some(s => s.verificationStatus !== "verified")) add("unverified_source", "Source verification is incomplete.");
    if ((q.difficulty === "unclassified") !== (q.difficultyBasis === "unclassified")) add("difficulty_basis_mismatch", "An estimate and its basis must be recorded consistently.");
    if (q.difficulty === "unclassified") add("difficulty_unclassified", "Difficulty is not yet estimated or empirically classified.", "review");
    if (/\b(always|never|obviously|all of the above|none of the above|best|most appropriate)\b/i.test(q.prompt)) add("wording_review", "Check absolutes, context and competing defensible answers.", "review");
    if (/\b(not|except)\b/i.test(q.prompt)) add("negative_wording", "Confirm that negative wording is clear and necessary.", "review");
    if (/\b(all rights reserved|official exam leak|leaked questions)\b/i.test(q.prompt)) add("provenance_risk", "Question provenance requires rejection or independent original rewriting.");
  }
  const identity = contentIdentity(input);
  const duplicateCandidates: Array<{ id: string; kind: "exact" | "near"; score: number; sameCompetency: boolean }> = [];
  for (const peer of peers) {
    if (!identity || !peer.question || typeof peer.question !== "object") continue;
    const other = peer.question as Record<string, unknown>;
    const current = input as Record<string, unknown>;
    if (identity === contentIdentity(other)) {
      duplicateCandidates.push({ id: peer.id, kind: "exact", score: 1, sameCompetency: current.competencyId === other.competencyId });
      if (answerIdentity(input) !== answerIdentity(other)) add("contradictory_answer_keys", "Identical question content has conflicting answer keys.");
      else add("exact_duplicate", `Matches candidate ${peer.id}; preserve history and publish at most one identity.`, peer.state === "published" ? "error" : "review");
    } else if (typeof current.prompt === "string" && typeof other.prompt === "string") {
      const score = nearDuplicateScore(current.prompt, other.prompt);
      if (score >= 0.8) {
        duplicateCandidates.push({ id: peer.id, kind: "near", score, sameCompetency: current.competencyId === other.competencyId });
        add("near_duplicate", `Lexical overlap with ${peer.id}; compare learning purpose and competency. This is not semantic verification.`, "review");
      }
    }
  }
  return { validatorVersion: QA_VERSION, structuralPass: !issues.some(i => i.severity === "error"), academicVerified: false as const,
    issues, duplicateCandidates, humanReviewRequired: ["factual accuracy and unsupported claims", "source currency and exact citation", "one defensible answer or complete answer set", "explanation and contradictions", "subject and competency alignment", "Bloom classification", "difficulty basis", "originality and duplicate purpose", "academic safety"],
  };
}

export function observedDifficulty(answered: number, correct: number) {
  if (!Number.isInteger(answered) || !Number.isInteger(correct) || correct < 0 || answered < correct) throw new RangeError("Invalid evidence counts");
  return { basis: "empirical_observation" as const, answered, correct, proportionCorrect: answered ? correct / answered : null,
    status: answered >= 30 ? "descriptive_evidence" : "insufficient_evidence", classification: "unclassified" as const };
}
