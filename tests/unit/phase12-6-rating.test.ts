import { describe, expect, it } from "vitest";
import { calculateExaminationRating, type RatingSubjectInput } from "@/lib/ratings/examination";

const policy = { id: "p", code: "test", version: 1, overallBenchmark: 75, subjectMinimum: 60, deferredRetakeMinimum: 80 };
const weights = [20, 20, 20, 15, 15, 10];
const inputs = (scores: number[]): RatingSubjectInput[] => scores.map((score, i) => ({ subjectId: String(i), subjectCode: String(i), subjectName: String(i), weightPercentage: weights[i], correctAnswers: score, eligibleAnswers: 100, unansweredAnswers: 0 }));

describe("practice weighted rating", () => {
  it.each([75, 100])("calculates six subjects at %s", (score) => {
    const result = calculateExaminationRating(policy, inputs(weights.map(() => score)));
    expect(result.overallRating).toBe(score);
    expect(result.status).toBe("meets_practice_benchmarks");
  });
  it("enforces the subject minimum independently of the average", () => {
    expect(calculateExaminationRating(policy, inputs([59, 100, 100, 100, 100, 100])).status).toBe("subject_minimum_not_met");
    expect(calculateExaminationRating(policy, inputs([60, 100, 100, 100, 100, 100])).status).toBe("meets_practice_benchmarks");
  });
  it("does not redistribute missing coverage", () => {
    const result = calculateExaminationRating(policy, inputs([100, 100, 100, 100, 100]));
    expect(result.overallRating).toBeNull();
    expect(result.status).toBe("incomplete_subject_coverage");
  });
  it("evaluates before display rounding", () => {
    const subjects = inputs([75, 75, 75, 75, 75, 75]);
    subjects[0] = { ...subjects[0], correctAnswers: 7499, eligibleAnswers: 10000 };
    const result = calculateExaminationRating(policy, subjects);
    expect(result.overallRating?.toFixed(2)).toBe("75.00");
    expect(result.status).toBe("overall_benchmark_not_met");
  });
  it("rejects invalid answer counts", () => {
    const subjects = inputs([75, 75, 75, 75, 75, 75]);
    subjects[0].unansweredAnswers = 30;
    expect(() => calculateExaminationRating(policy, subjects)).toThrow("Invalid subject evidence");
  });
  it("rejects duplicate subject evidence and preserves unanswered counts", () => {
    const subjects = inputs([50, 75, 75, 75, 75, 75]);
    subjects[0].unansweredAnswers = 10;
    expect(calculateExaminationRating(policy, subjects).subjects[0].unansweredAnswers).toBe(10);
    expect(calculateExaminationRating(policy, subjects).subjects[0].incorrectAnswers).toBe(40);
    expect(() => calculateExaminationRating(policy, [...subjects, subjects[0]])).toThrow("Duplicate subject evidence");
  });
});
