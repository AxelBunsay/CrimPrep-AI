"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
import { calculateExaminationRating, type RatingPolicy, type RatingSubjectInput } from "@/lib/ratings/examination";

async function getRatingContext() {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  return { user, supabase };
}

export async function calculateManualWeightedRating(input: Record<string, number>): Promise<{
  error?: string;
  result?: ReturnType<typeof calculateExaminationRating>;
}> {
  const ctx = await getRatingContext();
  if (!ctx) return { error: "Sign in before using the rating simulator." };
  const { data: policy } = await ctx.supabase.from("rating_policies")
    .select("id,policy_code,version,overall_benchmark,subject_minimum,deferred_retake_minimum")
    .eq("status", "active").maybeSingle();
  if (!policy) return { error: "The weighted rating policy is unavailable." };
  const { data: weights } = await ctx.supabase.from("rating_policy_subject_weights")
    .select("weight_percentage,sort_order,exam_blueprint_subjects(id,subject_code,official_name)")
    .eq("policy_id", policy.id).order("sort_order");
  if (weights?.length !== 6) return { error: "The six subject weights are unavailable." };

  const scoreSchema = z.record(z.string(), z.number().int().min(0).max(100));
  const parsed = scoreSchema.safeParse(input);
  if (!parsed.success) return { error: "Scores must be whole numbers from 0 to 100." };

  const subjects: RatingSubjectInput[] = (weights ?? []).map((row) => {
    const subject = row.exam_blueprint_subjects as unknown as { id: string; subject_code: string; official_name: string };
    const percentage = parsed.data[subject.id];
    return {
      subjectId: subject.id,
      subjectCode: subject.subject_code,
      subjectName: subject.official_name,
      weightPercentage: Number(row.weight_percentage),
      correctAnswers: percentage ?? 0,
      eligibleAnswers: percentage === undefined ? 0 : 100,
    };
  });
  if (Object.keys(parsed.data).length !== 6 || subjects.some((subject) => parsed.data[subject.subjectId] === undefined)) {
    return { error: "Enter a score for all six subjects." };
  }
  const result = calculateExaminationRating({
    id: policy.id,
    code: policy.policy_code,
    version: policy.version,
    overallBenchmark: Number(policy.overall_benchmark),
    subjectMinimum: Number(policy.subject_minimum),
    deferredRetakeMinimum: Number(policy.deferred_retake_minimum),
  }, subjects);

  const { error: saveError } = await ctx.supabase.from("manual_rating_simulations").insert({
    owner_id: ctx.user.id,
    policy_id: policy.id,
    subject_scores: Object.fromEntries(subjects.map((subject) => [subject.subjectId, parsed.data[subject.subjectId]])),
    overall_rating: result.overallRating,
    status: result.status,
    complete: result.complete,
    subject_count: result.subjectCount,
  });
  if (saveError) return { error: "Could not save the simulation." };
  revalidatePath("/rating");
  return { result };
}

export async function createAssessmentRatingSnapshot(attemptId: string): Promise<{ error?: string; success?: string }> {
  const parsed = z.string().uuid().safeParse(attemptId);
  if (!parsed.success) return { error: "Invalid assessment attempt." };
  const ctx = await getRatingContext();
  if (!ctx) return { error: "Sign in before rating an assessment." };
  const trusted = createTrustedServerClient();
  if (!trusted) return { error: "Trusted rating operations are unavailable." };

  const { data: mockExam } = await trusted.from("mock_examinations").select("policy_id").eq("attempt_id",parsed.data).eq("owner_id",ctx.user.id).maybeSingle();
  const policyQuery = trusted.from("rating_policies").select("id,policy_code,version,overall_benchmark,subject_minimum,deferred_retake_minimum,status");
  const [{ data: attempt }, { data: policy }] = await Promise.all([
    trusted.from("assessment_attempts").select("id,status").eq("id",parsed.data).eq("owner_id",ctx.user.id).maybeSingle(),
    mockExam ? policyQuery.eq("id",mockExam.policy_id).maybeSingle() : policyQuery.eq("status","active").maybeSingle(),

  ]);
  if (!attempt || !["submitted","expired"].includes(attempt.status)) return { error: "The attempt must be finalized before rating." };
  if (!policy) return { error: "A weighted rating policy is unavailable." };
  const { data: weights, error: weightsError } = await trusted.from("rating_policy_subject_weights")
    .select("weight_percentage,sort_order,blueprint_subject_id").eq("policy_id", policy.id).order("sort_order");
  if (weightsError || !weights?.length) return { error: "The subject weights are unavailable." };

  const { data: questions, error: questionsError } = await trusted.from("assessment_attempt_questions")
    .select("id,blueprint_subject_id,question_type,blueprint_id,blueprint_version")
    .eq("attempt_id",parsed.data).eq("owner_id",ctx.user.id);
  if (questionsError || !questions) return { error: "Could not load assessment questions." };
  const objectiveQuestions = questions.filter((question) => question.question_type !== "essay");
  if (!objectiveQuestions.length) return { error: "No eligible objective questions are available." };
  const policySubjects = new Set(weights.map((weight) => weight.blueprint_subject_id));
  if (objectiveQuestions.some((question) => !question.blueprint_subject_id || !policySubjects.has(question.blueprint_subject_id))) {
    return { error: "Some objective questions lack a subject mapping for this policy." };
  }
  const { data: essayEvaluations, error: essaysError } = await trusted.from("assessment_essay_evaluations")
    .select("attempt_question_id,evaluation_status").eq("attempt_id", parsed.data).eq("owner_id", ctx.user.id);
  if (essaysError || !essayEvaluations) return { error: "Could not load essay evaluation status." };

  const questionIds = objectiveQuestions.map((question) => question.id);
  const { data: scores, error: scoresError } = await trusted.from("assessment_objective_scores")
    .select("attempt_question_id,answered,is_correct")
    .eq("attempt_id",parsed.data).eq("owner_id",ctx.user.id).in("attempt_question_id",questionIds);
  if (scoresError || !scores || scores.length !== questionIds.length) return { error: "Objective scores are incomplete." };
  const scoreMap = new Map(scores.map((score) => [score.attempt_question_id, score]));

  const inputs: RatingSubjectInput[] = weights.map((weight) => {
    const subjectQuestions = objectiveQuestions.filter((question) => question.blueprint_subject_id === weight.blueprint_subject_id);
    const eligibleAnswers = subjectQuestions.length;
    const correctAnswers = subjectQuestions.filter((question) => scoreMap.get(question.id)?.answered && scoreMap.get(question.id)?.is_correct === true).length;
    const subject = weight as unknown as { blueprint_subject_id:string };
    return {
      subjectId: subject.blueprint_subject_id,
      subjectCode: "",
      subjectName: "",
      weightPercentage: Number(weight.weight_percentage),
      correctAnswers,
      eligibleAnswers,
      unansweredAnswers: subjectQuestions.filter((question) => !scoreMap.get(question.id)?.answered).length,
    };
  });
  const subjectNames = await trusted.from("exam_blueprint_subjects").select("id,subject_code,official_name").in("id",weights.map((weight)=>weight.blueprint_subject_id));
  const nameMap = new Map((subjectNames.data ?? []).map((subject)=>[subject.id,{code:subject.subject_code,name:subject.official_name}]));
  for (const input of inputs) {
    const name = nameMap.get(input.subjectId);
    input.subjectCode = name?.code ?? "";
    input.subjectName = name?.name ?? "Unassigned subject";
  }

  const ratingPolicy: RatingPolicy = {
    id: policy.id,
    code: policy.policy_code,
    version: policy.version,
    overallBenchmark: Number(policy.overall_benchmark),
    subjectMinimum: Number(policy.subject_minimum),
    deferredRetakeMinimum: Number(policy.deferred_retake_minimum),
  };
  const result = calculateExaminationRating(ratingPolicy, inputs);
  const subjectEvidence = result.subjects.map((subject) => ({
    subjectId: subject.subjectId,
    subjectCode: subject.subjectCode,
    subjectName: subject.subjectName,
    weightPercentage: subject.weightPercentage,
    correctAnswers: subject.correctAnswers,
    eligibleAnswers: subject.eligibleAnswers,
    unansweredAnswers: subject.unansweredAnswers,
    incorrectAnswers: subject.incorrectAnswers,
    subjectPercentage: subject.subjectPercentage,
    weightedContribution: subject.weightedContribution,
    minimumMet: subject.minimumMet,
    blueprintVersions: [...new Set(objectiveQuestions.filter((question) => question.blueprint_subject_id === subject.subjectId).map((question) => JSON.stringify({ id: question.blueprint_id, version: question.blueprint_version })))].map((value) => JSON.parse(value)),
    pendingEssays: questions.filter((question) => question.question_type === "essay" && question.blueprint_subject_id === subject.subjectId && !essayEvaluations.some((evaluation) => evaluation.attempt_question_id === question.id && ["completed", "unanswered"].includes(evaluation.evaluation_status))).length,
  }));

  const { error } = await trusted.from("assessment_rating_snapshots").upsert({
    owner_id: ctx.user.id,
    attempt_id: parsed.data,
    policy_id: policy.id,
    subject_evidence: subjectEvidence,
    overall_rating: result.overallRating,
    status: result.status,
    complete: result.complete,
    subject_count: result.subjectCount,
  }, { onConflict: "owner_id,attempt_id,policy_id", ignoreDuplicates: true });
  if (error) return { error: "Could not save the rating snapshot." };
  revalidatePath("/analytics");
  revalidatePath("/rating");
  return { success: "Assessment rating snapshot saved." };
}
