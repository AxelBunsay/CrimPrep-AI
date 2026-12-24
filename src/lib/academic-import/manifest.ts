import { z } from "zod";

const uuid = z.string().uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().trim().min(3).max(500);
const check = z.object({
  type: z.literal("multiple_choice"), prompt: z.string().min(10).max(2000),
  options: z.array(z.string().min(1).max(1000)).length(4), answer: z.string(),
  explanation: z.string().min(10).max(3000),
}).strict().refine((q) => new Set(q.options).size === 4 && q.options.includes(q.answer), "Invalid answer key");
const location = { subject_id: uuid, coverage_id: uuid, module_id: uuid };
const destination = z.discriminatedUnion("mode", [
  z.object({ ...location, mode: z.literal("new_revision"), lesson_id: uuid, expected_revision_id: uuid, expected_version: z.number().int().positive() }).strict(),
  z.object({ ...location, mode: z.literal("new_lesson"), slug: z.string().regex(/^[a-z0-9][a-z0-9-]{2,100}$/) }).strict(),
]);
export const importManifestSchema = z.object({
  schema_version: z.literal(1),
  entries: z.array(z.object({
    entry_key: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/), source_sha256: hash,
    destination, unresolved_decisions: z.array(z.never()).length(0),
    outcomes: z.array(z.string().regex(/^[A-Z]+:[0-9]+[.][0-9]+@[A-Za-z0-9_-]+$/)).min(1).max(100),
    reference_ids: z.array(uuid).min(1).max(100), competency_ids: z.array(uuid).min(1).max(100),
    snapshot: z.object({
      title: z.string().trim().min(3).max(240), introduction: z.string().max(5000),
      learning_objectives: z.array(text).min(1).max(100),
      sections: z.array(z.object({ heading: text, body: z.string().max(20000) }).strict()).max(100),
      key_terms: z.array(z.object({ term: text, definition: z.string().max(5000) }).strict()).max(100),
      review_points: z.array(text).max(100), summary: z.string().max(5000), knowledge_checks: z.array(check).max(100),
    }).strict(),
  }).strict()).min(1).max(20),
}).strict().superRefine((m, ctx) => {
  if (new Set(m.entries.map((e) => e.entry_key)).size !== m.entries.length) ctx.addIssue({ code: "custom", message: "Duplicate entry keys" });
  if (new TextEncoder().encode(JSON.stringify(m)).length > 1_000_000) ctx.addIssue({ code: "custom", message: "Manifest too large" });
});
export const importRegistrationSchema = z.object({ namespace: z.string().regex(/^[a-z0-9-]{3,80}$/), version: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/), manifest: importManifestSchema }).strict();
export const importDecisionSchema = z.object({ manifestId: uuid, hash, kind: z.enum(["curator", "operator"]), comment: z.string().trim().min(10).max(4000) }).strict();
export const importExecutionSchema = z.object({ manifestId: uuid, hash }).strict();
