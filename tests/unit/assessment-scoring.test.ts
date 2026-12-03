import { describe, expect, it } from "vitest";
import { scoreObjectiveResponse } from "../../src/lib/assessments/scoring";

describe("deterministic objective assessment scoring", () => {
  it("normalizes case and whitespace for single-answer objective types", () => {
    expect(scoreObjectiveResponse("multiple_choice", "  DOCUMENTED   AUTHORITY ", {
      correctAnswer: "Documented authority",
    })).toMatchObject({ answered: true, isCorrect: true, earnedPoints: 1 });
    expect(scoreObjectiveResponse("true_false", "TRUE", { correctAnswer: "true" }).isCorrect).toBe(true);
  });

  it("accepts configured identification alternatives using the same exact normalization", () => {
    expect(scoreObjectiveResponse("identification", " lawful search ", {
      correctAnswer: "judicial search",
      acceptedAlternatives: ["Lawful Search"],
    }).isCorrect).toBe(true);
    expect(scoreObjectiveResponse("identification", "lawful", {
      correctAnswer: "lawful search",
    }).isCorrect).toBe(false);
  });

  it("supports exact normalized answers for conceptual and situational objective types", () => {
    expect(scoreObjectiveResponse("conceptual", "NARROW   SCOPE", { correctAnswer: "narrow scope" }).isCorrect).toBe(true);
    expect(scoreObjectiveResponse("situational", "documented authority", { correctAnswer: "documented authority" }).isCorrect).toBe(true);
  });

  it("uses exact-set matching for multiple-response answers regardless of order", () => {
    const key = { correctAnswer: "authority", correctAnswers: ["authority", "narrow scope"] };
    expect(scoreObjectiveResponse("multiple_response", ["NARROW SCOPE", "authority"], key).isCorrect).toBe(true);
    expect(scoreObjectiveResponse("multiple_response", ["authority"], key).isCorrect).toBe(false);
    expect(scoreObjectiveResponse("multiple_response", ["authority", "narrow scope", "review"], key).isCorrect).toBe(false);
  });

  it("treats missing or blank answers as unanswered with zero points", () => {
    expect(scoreObjectiveResponse("conceptual", null, { correctAnswer: "accountability" })).toEqual({
      answered: false,
      isCorrect: null,
      earnedPoints: 0,
      possiblePoints: 1,
    });
    expect(scoreObjectiveResponse("situational", "   ", { correctAnswer: "review" }).answered).toBe(false);
  });

  it("keeps cleared and JSON-null responses unanswered without retaining prior correctness", () => {
    const key = { correctAnswer: "documented authority" };
    expect(scoreObjectiveResponse("identification", null, key)).toMatchObject({
      answered: false, isCorrect: null, earnedPoints: 0,
    });
    expect(scoreObjectiveResponse("identification", JSON.parse("null"), key)).toMatchObject({
      answered: false, isCorrect: null, earnedPoints: 0,
    });
    expect(scoreObjectiveResponse("identification", "", key)).toMatchObject({
      answered: false, isCorrect: null, earnedPoints: 0,
    });
  });

  it("rejects malformed multiple-response arrays without scoring them", () => {
    expect(scoreObjectiveResponse("multiple_response", [null] as unknown as string[], {
      correctAnswer: "authority",
      correctAnswers: ["authority"],
    })).toMatchObject({ answered: false, isCorrect: null, earnedPoints: 0 });
  });
});