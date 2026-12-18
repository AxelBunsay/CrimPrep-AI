"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getQualityContext } from "@/lib/question-quality/context";
import { qualityQuestionSchema, validateQualityQuestion } from "@/lib/question-quality/validation";
import { canApproveQuestion } from "@/lib/learning/source-eligibility";

export async function reviewQuestionQuality(form: FormData): Promise<void> {
  const ctx = await getQualityContext();
  if (!ctx) redirect("/question-quality?error=access_denied");
  const input = z.object({ id:z.string().uuid(), expected:z.coerce.number().int().min(0), action:z.enum(["validate","approve","publish","retire"]), note:z.string().max(4000) }).safeParse({id:form.get("id"),expected:form.get("expected"),action:form.get("action"),note:form.get("note")??""});
  if (!input.success) redirect("/question-quality?error=invalid_request");
  const {data:q} = await ctx.client.from("question_quality_versions").select("id,question,test_owner,author_id").eq("id",input.data.id).maybeSingle();
  if (!q || (ctx.scope === "synthetic" && q.test_owner !== ctx.user.id)) redirect("/question-quality?error=access_denied");
  if ((input.data.action === "approve" || input.data.action === "publish") && !canApproveQuestion(q.author_id, ctx.user.id)) {
    redirect(`/question-quality/${q.id}?error=author_cannot_approve`);
  }
  let report = null;
  if (input.data.action === "validate") {
    const {data:peers,error} = await ctx.client.from("question_quality_versions").select("id,question,state").neq("id",q.id).neq("state","retired").limit(1000);
    if(error || !peers || peers.length === 1000) redirect(`/question-quality/${q.id}?error=validation_inventory_unavailable`);
    report = validateQualityQuestion(q.question,peers);
  }
  const keys=["factualAccuracy","answerDefensibility","sourceCurrency","subjectAlignment","competencyAlignment","cognitiveClassification","difficultyBasis","duplicatePurpose","originality","academicSafety"];
  const checklist=Object.fromEntries(keys.map(key=>[key,form.get(key)==="on"]));
  const {data,error}=await ctx.trusted.rpc("transition_question_quality",{p_id:q.id,p_expected:input.data.expected,p_action:input.data.action,p_actor:ctx.user.id,p_report:report,p_note:input.data.note,p_checklist:checklist});
  if(error || !data?.ok) redirect(`/question-quality/${q.id}?error=${data?.error==="stale_review"?"stale_review":"review_requirements_not_met"}`);
  revalidatePath("/question-quality"); revalidatePath("/mock-exams");
  redirect(`/question-quality/${q.id}?saved=true`);
}

export async function createQuestionRevision(form: FormData): Promise<void> {
  const ctx=await getQualityContext(); if(!ctx) redirect("/question-quality?error=access_denied");
  const id=z.string().uuid().safeParse(form.get("parentId")); if(!id.success) redirect("/question-quality?error=invalid_request");
  const {data:parent}=await ctx.client.from("question_quality_versions").select("*").eq("id",id.data).maybeSingle();
  if(!parent || (ctx.scope==="synthetic" && parent.test_owner!==ctx.user.id)) redirect("/question-quality?error=access_denied");
  let input: unknown;
  try { input=JSON.parse(String(form.get("question"))); } catch { redirect(`/question-quality/${parent.id}?error=invalid_question`); }
  const parsed=qualityQuestionSchema.safeParse(input);
  if(!parsed.success) redirect(`/question-quality/${parent.id}?error=invalid_question`);
  const {data,error}=await ctx.trusted.from("question_quality_versions").insert({lineage_id:parent.lineage_id,version:parent.version+1,parent_id:parent.id,origin:parent.test_owner?"synthetic":"original",test_owner:parent.test_owner,author_id:ctx.user.id,lesson_id:parent.lesson_id,revision_id:parent.revision_id,question:parsed.data,last_actor:ctx.user.id,audit:{revisedFrom:parent.id}}).select("id").single();
  if(error || !data) redirect(`/question-quality/${parent.id}?error=revision_conflict`);
  revalidatePath("/question-quality");redirect(`/question-quality/${data.id}`);
}
