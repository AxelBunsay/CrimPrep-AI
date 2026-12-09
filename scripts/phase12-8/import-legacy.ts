import { createClient } from "@supabase/supabase-js";
import { adaptLegacy, classifyLegacy, readLegacyAudit } from "./audit.ts";
if (process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:56001" || process.env.AI_ENABLED !== "false" || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Explicit local instance A configuration with AI disabled required");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: {persistSession:false,autoRefreshToken:false} });
const rows = classifyLegacy(readLegacyAudit());
if (rows.length !== 608) throw new Error("Expected preserved instance-A mapping inventory");
let inserted = 0;
for (const row of rows) {
  const existing = await db.from("question_quality_versions").select("id,state,state_version").eq("legacy_mapping_id",row.mapping_id).eq("origin","legacy").eq("version",1).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    if(existing.data.state === "draft") {
      const retry=await db.rpc("transition_question_quality",{p_id:existing.data.id,p_expected:existing.data.state_version,p_action:"validate",p_report:row.validation});
      if(retry.error || !retry.data?.ok)throw retry.error??new Error("Resumed validation failed");
    }
    continue;
  }
  const saved = await db.from("question_quality_versions").insert({legacy_mapping_id:row.mapping_id,origin:"legacy",lesson_id:row.lesson_id,revision_id:row.revision_id,question:adaptLegacy(row),audit:row.audit}).select("id").single();
  if (saved.error) throw saved.error;
  const checked = await db.rpc("transition_question_quality",{p_id:saved.data.id,p_expected:0,p_action:"validate",p_report:row.validation});
  if (checked.error || !checked.data?.ok) throw checked.error ?? new Error("Validation recording failed");
  inserted++;
}
console.log(JSON.stringify({audited:rows.length,inserted,approved:0,published:0,externalAiCalls:0}));
