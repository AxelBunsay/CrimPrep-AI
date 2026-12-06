"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createTrustedServerClient } from "@/lib/supabase/server";

export async function createMistakeRetry(attemptQuestionId: string) {
  const parsed = z.string().uuid().safeParse(attemptQuestionId);
  if (!parsed.success) return { error: "Invalid mistake." };
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in before retrying mistakes." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Trusted practice configuration is unavailable." };

  const [{ data: question }, , { data: score }, { data: key }, { data: original }] = await Promise.all([
    trusted.from("assessment_attempt_questions").select("id,attempt_id,generated_question_id,owner_id,question_type,question_payload,subject_label,blueprint_subject_id,competency_id,possible_points").eq("id",parsed.data).eq("owner_id",user.id).maybeSingle(),
    trusted.from("assessment_attempts").select("id,status").eq("owner_id",user.id).maybeSingle(),
    trusted.from("assessment_objective_scores").select("answered,is_correct").eq("attempt_question_id",parsed.data).eq("owner_id",user.id).maybeSingle(),
    trusted.from("assessment_attempt_answer_keys").select("answer_payload").eq("attempt_question_id",parsed.data).eq("owner_id",user.id).maybeSingle(),
    trusted.from("assessment_attempt_questions").select("id,attempt_id,generated_question_id").eq("id",parsed.data).eq("owner_id",user.id).maybeSingle(),
  ]);
  if (!question || !original) return { error: "This mistake is unavailable." };
  const { data: attemptRow } = await trusted.from("assessment_attempts").select("id,status").eq("id",question.attempt_id).eq("owner_id",user.id).maybeSingle();
  if (!attemptRow || !["submitted","expired"].includes(attemptRow.status)) return { error: "Mistake retries are available only after the original attempt is finalized." };
  if (!score || (score.is_correct !== false && score.answered !== false)) return { error: "Only incorrect or unanswered objective mistakes can be retried." };
  if (!key) return { error: "This mistake has no protected answer snapshot." };
  const { data: sourceQuestion } = await trusted.from("generated_questions").select("id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,source_version,blueprint_subject_id,competency_id").eq("id",question.generated_question_id).eq("owner_id",user.id).maybeSingle();
  const retryPayload = sourceQuestion?.question_payload ?? question.question_payload;
  const retryQuestionType = sourceQuestion?.question_type ?? question.question_type;

  const { data: session,error: sessionError } = await trusted.from("review_sessions").insert({
    owner_id:user.id,
    title:"Mistake Retry",
    status:"saved",
    format:"quiz",
    objective_types:[retryQuestionType],
    objective_count:1,
    essay_count:0,
    difficulty:"mixed",
    timed:false,
    time_limit_minutes:null,
    language:"english",
    personal_notes:null,
    coverage_summary:"Mistake recovery • original submitted attempt",
  }).select("id").single();
  if(sessionError||!session) return { error:`Could not create a mistake retry: ${sessionError?.message ?? "unknown database error"}` };
  const fingerprint=`mistake:${parsed.data}`;
  const { data: job,error:jobError }=await trusted.from("ai_generation_jobs").insert({
    owner_id:user.id,
    review_session_id:session.id,
    status:"ready",
    format:"quiz",
    objective_count:1,
    essay_count:0,
    difficulty:"mixed",
    language:"english",
    source_fingerprint:fingerprint,
    configuration_fingerprint:fingerprint,
    allowed_source_chunk_ids:[],
    provider:"pre-authored",
    model:"mistake-retry-v1",
    completed_at:new Date().toISOString(),
  }).select("id").single();
  if(jobError||!job){
    await trusted.from("review_sessions").delete().eq("id",session.id).eq("owner_id",user.id);
    return {error:`Could not prepare the retry question: ${jobError?.message ?? "unknown database error"}`};
  }
  const { data: generated,error:generatedError }=await trusted.from("generated_questions").insert({
    owner_id:user.id,
    job_id:job.id,
    review_session_id:session.id,
    question_type:retryQuestionType,
    question_payload:retryPayload,
    source_chunk_ids:sourceQuestion?.source_chunk_ids ?? [],
    pdf_pages:sourceQuestion?.pdf_pages ?? [],
    difficulty:sourceQuestion?.difficulty ?? "mixed",
    ai_generated:false,
    ambiguous:false,
    source_version:`mistake-retry:${parsed.data}`,
    blueprint_subject_id:sourceQuestion?.blueprint_subject_id ?? question.blueprint_subject_id,
    competency_id:sourceQuestion?.competency_id ?? question.competency_id,
  }).select("id").single();
  if(generatedError||!generated){
    await trusted.from("review_sessions").delete().eq("id",session.id).eq("owner_id",user.id);
    return {error:`Could not copy the mistake question: ${generatedError?.message ?? "unknown database error"}`};
  }
  const { error:answerError }=await trusted.from("generated_question_answers").insert({
    owner_id:user.id,
    question_id:generated.id,
    answer_payload:key.answer_payload,
  });
  if(answerError){
    await trusted.from("review_sessions").delete().eq("id",session.id).eq("owner_id",user.id);
    return {error:`Could not preserve the retry answer key: ${answerError?.message ?? "unknown database error"}`};
  }
  revalidatePath("/mistakes");
  revalidatePath("/review");
  return {success:"Mistake retry created.",sessionId:session.id};
}
