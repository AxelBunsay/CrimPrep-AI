import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { contentIdentity, answerIdentity, validateQualityQuestion } from "../../src/lib/question-quality/validation.ts";

export type AuditRow = {
  mapping_id: string; lesson_id: string; revision_id: string; check_index: number;
  mapping_prompt: string; mapping_type: string; cognitive_level_id: string | null; classification_status: string;
  lesson_title: string; lesson_status: string; verification_status: string; source_version: number;
  question: Record<string, unknown>; module_status: string; coverage_id: string; coverage_title: string;
  subject_id: string; subject_code: string; subject_name: string; revision_version: number; revision_status: string;
  previous_eligible: boolean;
  competencies: Array<{ id: string; title: string; subjectId: string; revisionId: string }>;
  sources: Array<{ referenceId: string; title: string; url: string; locator: string; revisionDate: string | null; verificationStatus: string }>;
};
export function readLegacyAudit(): AuditRow[] {
  const db = "supabase_db_crimprep-p11-20880fed9979";
  if (!execFileSync("docker", ["port", db, "5432"], { encoding: "utf8" }).startsWith("0.0.0.0:56002")) throw new Error("Instance A required");
  return JSON.parse(execFileSync("docker", ["exec", "-i", db, "psql", "-X", "-U", "supabase_admin", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: readFileSync(new URL("./audit.sql", import.meta.url), "utf8"), encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  }));
}
export function adaptLegacy(row: AuditRow) {
  return {
    ...row.question,
    options: row.question.options ?? (row.question.type === "true_false" ? ["True", "False"] : []),
    subjectId: row.subject_id,
    competencyId: row.competencies.find(c => c.subjectId === row.subject_id)?.id ?? null,
    bloomLevelId: row.cognitive_level_id,
    difficulty: "unclassified", difficultyBasis: "unclassified",
    sources: row.sources.filter(s => s.verificationStatus === "verified").map(s => ({ ...s, publicationDate: s.revisionDate, revisionDate: null })),
  };
}
export function classifyLegacy(rows: AuditRow[]) {
  const groups = new Map<string, AuditRow[]>();
  for (const row of rows) { const key = contentIdentity(row.question) ?? row.mapping_id; groups.set(key, [...(groups.get(key) ?? []), row]); }
  return rows.map(row => {
    const group = groups.get(contentIdentity(row.question) ?? row.mapping_id)!;
    const canonical = [...group].sort((a,b) => Number(b.previous_eligible)-Number(a.previous_eligible) || a.mapping_id.localeCompare(b.mapping_id))[0];
    const reasons: string[] = [];
    if (!["multiple_choice", "multiple_response", "true_false", "identification"].includes(String(row.question.type))) reasons.push("unsupported_question_format");
    if (new Set(group.map(r => r.subject_id)).size > 1) reasons.push("shared_cross_subject_content");
    if (new Set(group.map(r => answerIdentity(r.question))).size > 1) reasons.push("contradictory_answer_keys");
    if (!row.question.answer || (Array.isArray(row.question.answer) && !row.question.answer.length)) reasons.push("missing_answer_key");
    if (typeof row.question.explanation !== "string" || !row.question.explanation.trim()) reasons.push("missing_explanation");
    if (!row.sources.some(s => s.verificationStatus === "verified" && s.url)) reasons.push("missing_source");
    if (!row.subject_id || !row.competencies.some(c => c.subjectId === row.subject_id)) reasons.push("missing_curriculum_mapping");
    if (row.lesson_status !== "published" || row.module_status !== "published" || row.revision_status !== "published" || row.verification_status !== "verified") reasons.push("unpublished_or_unverified_content");
    if (row.revision_version !== row.source_version || row.mapping_prompt !== row.question.prompt || row.mapping_type !== row.question.type || !row.cognitive_level_id) reasons.push("invalid_or_incomplete_metadata");
    if (row.mapping_id !== canonical.mapping_id) reasons.push("duplicate_content");
    return { ...row, audit: { previousEligible: row.previous_eligible, reasons, primaryReason: row.previous_eligible ? "previously_eligible" : reasons[0] ?? "other_legacy_restriction", canonicalMappingId: canonical.mapping_id,
      duplicateGroupSize: group.length, difficulty: "unclassified", academicApproval: "not_recorded" }, validation: validateQualityQuestion(adaptLegacy(row)) };
  });
}
if (process.argv[1]?.endsWith("audit.ts")) {
  const rows = classifyLegacy(readLegacyAudit());
  if (process.argv.includes("--records")) process.stdout.write(JSON.stringify(rows.map(r => ({ mappingId:r.mapping_id, lessonId:r.lesson_id, revisionId:r.revision_id, subject:r.subject_code, ...r.audit })),null,2));
  else {
    const counts = (keys: string[]) => Object.fromEntries([...new Set(keys)].sort().map(key => [key, keys.filter(k => k === key).length]));
    console.log(JSON.stringify({ total: rows.length, previousEligible: rows.filter(r=>r.previous_eligible).length, primaryReasons: counts(rows.map(r=>r.audit.primaryReason)), overlappingReasons: counts(rows.flatMap(r=>r.audit.reasons)), structuralPass: rows.filter(r=>r.validation.structuralPass).length }, null, 2));
  }
}
