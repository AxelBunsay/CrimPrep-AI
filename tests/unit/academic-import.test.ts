import { describe, expect, it, vi, beforeEach } from "vitest";
import { importManifestSchema } from "@/lib/academic-import/manifest";
import { registerAcademicImport, decideAcademicImport, executeAcademicImport, readAcademicImport } from "@/app/actions/academic-import";
const { auth, rpc, from } = vi.hoisted(() => ({ auth: vi.fn(), rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/auth/get-user", () => ({ getAuthenticatedUser: auth }));
vi.mock("@/lib/supabase/server", () => ({ createTrustedServerClient: () => ({ rpc, from }) }));
const id = "11111111-1111-4111-8111-111111111111";
const manifest = () => ({ schema_version: 1, entries: [{
  entry_key: "test", source_sha256: "a".repeat(64), unresolved_decisions: [],
  outcomes: ["CLJ:1.1@2024"], reference_ids: [id], competency_ids: [id],
  destination: { mode: "new_lesson", subject_id: id, coverage_id: id, module_id: id, slug: "synthetic-test" },
  snapshot: { title: "Synthetic draft", introduction: "Synthetic introduction", learning_objectives: ["Explain the synthetic concept"], sections: [], key_terms: [], review_points: [], summary: "Synthetic summary", knowledge_checks: [] },
}] });
beforeEach(() => { vi.clearAllMocks(); auth.mockResolvedValue({ id }); rpc.mockResolvedValue({ data: id, error: null }); });
describe("academic import", () => {
 it("restricts manifest reads to authorized scope and author identity", async () => {
  const record = { id, author_id: id, synthetic_owner: null, payload_sha256: "a".repeat(64) };
  const mockReads = (scope: string, author: string, owner: string | null = null) => {
    from.mockImplementation((table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ error: null, data: table === "learning_content_reviewers" ? { scope, synthetic_owner: null } : { ...record, author_id: author, synthetic_owner: owner } }) }) }) }));
  };
  mockReads("author", id);
  expect(await readAcademicImport(id)).toHaveProperty("manifest.payload_sha256");
  mockReads("author", "22222222-2222-4222-8222-222222222222");
  expect(await readAcademicImport(id)).toHaveProperty("error");
  mockReads("academic", id, id);
  expect(await readAcademicImport(id)).toHaveProperty("error");
 });
 it("blocks anonymous or malformed manifest reads", async () => {
  auth.mockResolvedValue(null);
  expect(await readAcademicImport(id)).toHaveProperty("error");
  expect(await readAcademicImport("invalid")).toHaveProperty("error");
  expect(from).not.toHaveBeenCalled();
 });
 it("accepts a complete synthetic draft manifest", () => expect(importManifestSchema.safeParse(manifest()).success).toBe(true));
 it("blocks unresolved mappings and proposal files", () => {
  expect(importManifestSchema.safeParse({ ...manifest(), execution_allowed: false }).success).toBe(false);
  const m = manifest(); expect(importManifestSchema.safeParse({ ...m, entries: [{ ...m.entries[0], unresolved_decisions: ["pending"] }] }).success).toBe(false);
 });
 it("rejects duplicate keys, missing provenance and unknown structure", () => {
  const m = manifest();
  expect(importManifestSchema.safeParse({ ...m, entries: [...m.entries, ...m.entries] }).success).toBe(false);
  expect(importManifestSchema.safeParse({ ...m, entries: [{ ...m.entries[0], reference_ids: [] }] }).success).toBe(false);
  expect(importManifestSchema.safeParse({ ...m, entries: [{ ...m.entries[0], destination: { ...m.entries[0].destination, mode: "new_area" } }] }).success).toBe(false);
 });
 it("rejects invalid answer keys", () => {
  const m = manifest();
  const check = { type: "multiple_choice", prompt: "Which response is supported?", options: ["one", "two", "three", "four"], answer: "five", explanation: "A synthetic explanation" };
  expect(importManifestSchema.safeParse({ ...m, entries: [{ ...m.entries[0], snapshot: { ...m.entries[0].snapshot, knowledge_checks: [check] } }] }).success).toBe(false);
 });
 it("uses authenticated authorship, never client actor identity", async () => {
  await registerAcademicImport({ namespace: "synthetic-test", version: "v1", manifest: manifest() });
  expect(rpc).toHaveBeenCalledWith("register_academic_import", expect.objectContaining({ p_author: id }));
  rpc.mockClear();
  expect(await registerAcademicImport({ namespace: "synthetic-test", version: "v1", manifest: manifest(), author_id: id })).toHaveProperty("error");
  expect(rpc).not.toHaveBeenCalled();
 });
 it("denies unauthenticated decisions and execution before RPC", async () => {
  auth.mockResolvedValue(null);
  expect(await decideAcademicImport({ manifestId: id, hash: "a".repeat(64), kind: "curator", comment: "Synthetic mapping decision" })).toHaveProperty("error");
  expect(await executeAcademicImport({ manifestId: id, hash: "a".repeat(64) })).toHaveProperty("error");
  expect(rpc).not.toHaveBeenCalled();
 });
 it("binds decisions and execution to authenticated actor and exact hash", async () => {
  await decideAcademicImport({ manifestId: id, hash: "a".repeat(64), kind: "operator", comment: "Synthetic operator authorization" });
  await executeAcademicImport({ manifestId: id, hash: "a".repeat(64) });
  expect(rpc).toHaveBeenLastCalledWith("execute_academic_import", { p_manifest: id, p_actor: id, p_hash: "a".repeat(64) });
 });
 it("never returns raw database errors", async () => {
  rpc.mockResolvedValue({ error: { message: "private diagnostic" }, data: null });
  expect(JSON.stringify(await executeAcademicImport({ manifestId: id, hash: "a".repeat(64) }))).not.toContain("private diagnostic");
 });
});
