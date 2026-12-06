export type RatingSubjectInput = {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  weightPercentage: number;
  correctAnswers: number;
  eligibleAnswers: number;
  unansweredAnswers?: number;
};

export type RatingPolicy = {
  id: string;
  code: string;
  version: number;
  overallBenchmark: number;
  subjectMinimum: number;
  deferredRetakeMinimum: number;
};

export type SubjectRating = RatingSubjectInput & {
  subjectPercentage: number | null;
  weightedContribution: number | null;
  minimumMet: boolean | null;
  unansweredAnswers: number;
  incorrectAnswers: number;
};

export type ExaminationRatingStatus =
  | "meets_practice_benchmarks"
  | "overall_benchmark_not_met"
  | "subject_minimum_not_met"
  | "overall_and_subject_benchmarks_not_met"
  | "incomplete_subject_coverage"
  | "insufficient_evidence";

export type ExaminationRatingResult = {
  status: ExaminationRatingStatus;
  complete: boolean;
  subjectCount: number;
  overallRating: number | null;
  gapToOverallBenchmark: number | null;
  subjects: SubjectRating[];
  belowMinimumSubjectNames: string[];
  improvementRequirements: Array<{ subjectName: string; requiredPercentage: number; gapPercentage: number }>;
};

export function calculateExaminationRating(
  policy: RatingPolicy,
  inputs: RatingSubjectInput[],
): ExaminationRatingResult {
  const subjectMap = new Map<string, RatingSubjectInput>();
  for (const input of inputs) subjectMap.set(input.subjectId, input);
  if (subjectMap.size !== inputs.length) throw new Error("Duplicate subject evidence");
  const normalized = inputs.map((input) => {
    const { eligibleAnswers, correctAnswers } = input;
    const unansweredAnswers = input.unansweredAnswers ?? 0;
    if (!Number.isInteger(eligibleAnswers) || !Number.isInteger(correctAnswers) || !Number.isInteger(unansweredAnswers) || eligibleAnswers < 0 || correctAnswers < 0 || unansweredAnswers < 0 || correctAnswers + unansweredAnswers > eligibleAnswers || !Number.isFinite(input.weightPercentage) || input.weightPercentage <= 0 || input.weightPercentage > 100) {
      throw new Error("Invalid subject evidence");
    }
    const incorrectAnswers = eligibleAnswers - correctAnswers - unansweredAnswers;
    const subjectPercentage = eligibleAnswers > 0
      ? (correctAnswers / eligibleAnswers) * 100
      : null;
    const weightedContribution = subjectPercentage === null
      ? null
      : subjectPercentage * input.weightPercentage / 100;
    return {
      ...input,
      correctAnswers,
      eligibleAnswers,
      unansweredAnswers,
      incorrectAnswers,
      subjectPercentage,
      weightedContribution,
      minimumMet: subjectPercentage === null ? null : subjectPercentage >= policy.subjectMinimum,
    };
  });

  const subjectCount = normalized.filter((subject) => subject.eligibleAnswers > 0).length;
  const complete = subjectMap.size === 6 && subjectCount === 6 && normalized.every((subject) => subject.eligibleAnswers > 0)
    && normalized.reduce((sum, subject) => sum + subject.weightPercentage, 0) === 100;
  if (!complete) {
    return {
      status: "incomplete_subject_coverage",
      complete: false,
      subjectCount,
      overallRating: null,
      gapToOverallBenchmark: null,
      subjects: normalized,
      belowMinimumSubjectNames: normalized.filter((subject) => subject.minimumMet === false).map((subject) => subject.subjectName),
      improvementRequirements: [],
    };
  }

  const overallRating = normalized.reduce((sum, subject) => sum + (subject.weightedContribution ?? 0), 0);
  const belowMinimum = normalized.filter((subject) => (subject.subjectPercentage ?? 0) < policy.subjectMinimum);
  const improvementRequirements = belowMinimum.map((subject) => {
    const requiredPercentage = policy.subjectMinimum;
    return {
      subjectName: subject.subjectName,
      requiredPercentage,
      gapPercentage: Math.max(0, requiredPercentage - (subject.subjectPercentage ?? 0)),
    };
  });
  const gapToOverallBenchmark = policy.overallBenchmark - overallRating;
  let status: ExaminationRatingStatus;
  if (normalized.some((subject) => subject.eligibleAnswers === 0)) {
    status = "insufficient_evidence";
  } else if (overallRating >= policy.overallBenchmark && belowMinimum.length === 0) {
    status = "meets_practice_benchmarks";
  } else if (overallRating >= policy.overallBenchmark && belowMinimum.length > 0) {
    status = "subject_minimum_not_met";
  } else if (overallRating < policy.overallBenchmark && belowMinimum.length === 0) {
    status = "overall_benchmark_not_met";
  } else {
    status = "overall_and_subject_benchmarks_not_met";
  }

  return {
    status,
    complete,
    subjectCount,
    overallRating,
    gapToOverallBenchmark,
    subjects: normalized,
    belowMinimumSubjectNames: belowMinimum.map((subject) => subject.subjectName),
    improvementRequirements,
  };
}
