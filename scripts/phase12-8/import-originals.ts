import {createClient} from "@supabase/supabase-js";
import {readLegacyAudit} from "./audit.ts";
import {originalDrafts} from "./original-drafts.ts";
import {validateQualityQuestion} from "../../src/lib/question-quality/validation.ts";
if(process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:56001" || process.env.AI_ENABLED!=="false" || !process.env.SUPABASE_SERVICE_ROLE_KEY)throw new Error("Local instance A with AI disabled required");
const authorId=process.env.ACADEMIC_DRAFT_AUTHOR_ID;
if(!authorId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(authorId))throw new Error("An explicitly authorized academic draft author UUID is required; no author attribution will be inferred.");
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const author=await db.auth.admin.getUserById(authorId);if(author.error||!author.data.user)throw new Error("The configured academic draft author does not exist in the isolated authorized environment.");
const rows=readLegacyAudit();if(rows.length!==608)throw new Error("Unexpected legacy inventory");
const blooms=await db.from("bloom_cognitive_levels").select("id,level_code");if(blooms.error)throw blooms.error;
const understanding=blooms.data.find(b=>b.level_code==="understanding");if(!understanding)throw new Error("Understanding classification unavailable");
let inserted=0;
for(const draft of originalDrafts){
 const existing=await db.from("question_quality_versions").select("id,state,state_version,question").eq("origin","original").eq("audit->>draftCode",draft.code).maybeSingle();if(existing.error)throw existing.error;
 let saved=existing.data;
 if(!saved){
  const row=rows.filter(r=>r.subject_code===draft.subject && r.coverage_title===draft.coverage && r.revision_status==="published").sort((a,b)=>a.mapping_id.localeCompare(b.mapping_id))[0];
  const competency=row?.competencies.find(c=>c.subjectId===row.subject_id);if(!row||!competency)throw new Error("Exact curriculum linkage unavailable: "+draft.code);
  const question={type:"multiple_choice",prompt:draft.prompt,options:draft.options,answer:draft.answer,explanation:draft.explanation,subjectId:row.subject_id,competencyId:competency.id,bloomLevelId:understanding.id,difficulty:"unclassified",difficultyBasis:"unclassified",sources:[draft.source]};
  const made=await db.from("question_quality_versions").insert({origin:"original",author_id:authorId,lesson_id:row.lesson_id,revision_id:row.revision_id,question,audit:{draftCode:draft.code,sourceTextCheckedOn:"2026-12-06",academicApproval:"not_recorded",alignment:"proposed; academic confirmation required",sourceCurrency:"cited version; applicability and amendments require academic review"}}).select("id,state,state_version,question").single();if(made.error)throw made.error;saved=made.data;inserted++;
 }
 if(saved.state==="draft"){
  const report=validateQualityQuestion(saved.question);if(!report.structuralPass)throw new Error("Draft failed structure: "+draft.code);
  const checked=await db.rpc("transition_question_quality",{p_id:saved.id,p_expected:saved.state_version,p_action:"validate",p_report:report});if(checked.error||!checked.data?.ok)throw checked.error??new Error("Validation failed");
 }
}
console.log(JSON.stringify({originalDrafts:originalDrafts.length,inserted,academicApprovals:0,published:0,externalAiCalls:0}));
