"use server";

import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createTrustedServerClient } from "@/lib/supabase/server";
import { importRegistrationSchema, importDecisionSchema, importExecutionSchema } from "@/lib/academic-import/manifest";

async function context() {
  const user = await getAuthenticatedUser();
  const db = createTrustedServerClient();
  if (!user || !db) return null;
  return { user, db };
}

export async function registerAcademicImport(input: unknown) {
  const parsed = importRegistrationSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid or unresolved import manifest." };
  const ctx = await context();
  if (!ctx) return { error: "Authenticated workflow access required." };
  const { data, error } = await ctx.db.rpc("register_academic_import", {
    p_namespace: parsed.data.namespace, p_version: parsed.data.version,
    p_author: ctx.user.id, p_payload: parsed.data.manifest,
  });
  return error ? { error: "Import registration rejected." } : { manifestId: data as string };
}

export async function decideAcademicImport(input: unknown) {
  const parsed = importDecisionSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid manifest decision." };
  const ctx = await context();
  if (!ctx) return { error: "Authenticated workflow access required." };
  const { error } = await ctx.db.rpc("decide_academic_import", {
    p_manifest: parsed.data.manifestId, p_actor: ctx.user.id, p_kind: parsed.data.kind,
    p_hash: parsed.data.hash, p_comment: parsed.data.comment,
  });
  return error ? { error: "Independent manifest decision rejected." } : { ok: true };
}

export async function executeAcademicImport(input: unknown) {
  const parsed = importExecutionSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid import request." };
  const ctx = await context();
  if (!ctx) return { error: "Authenticated workflow access required." };
  const { data, error } = await ctx.db.rpc("execute_academic_import", {
    p_manifest: parsed.data.manifestId, p_actor: ctx.user.id, p_hash: parsed.data.hash,
  });
  return error ? { error: "Draft import rejected; no partial import was committed." } : { receipts: data };
}

// Mapping decisions require access to the exact server-hashed payload, not a caller's claim.
export async function readAcademicImport(input: unknown) {
  if (typeof input !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input)) return { error: "Invalid manifest identity." };
  const ctx = await context();
  if (!ctx) return { error: "Authenticated workflow access required." };
  const { data: role, error: roleError } = await ctx.db.from("learning_content_reviewers").select("scope,synthetic_owner").eq("user_id", ctx.user.id).maybeSingle();
  if (roleError || !role) return { error: "Workflow access denied." };
  const { data: manifest, error } = await ctx.db.from("academic_import_manifests").select("id,namespace,package_version,author_id,synthetic_owner,payload,payload_sha256,created_at").eq("id", input).maybeSingle();
  if (error || !manifest || manifest.synthetic_owner !== role.synthetic_owner ||
      (["author", "synthetic_author"].includes(role.scope) && manifest.author_id !== ctx.user.id)) return { error: "Workflow access denied." };
  return { manifest };
}
