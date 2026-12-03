import { describe, expect, it } from "vitest";
import { DeterministicMockEssayEvaluator } from "../../src/lib/assessments/essay-evaluation";

describe("provider-independent essay evaluation contract", () => {
  it("returns deterministic concept-coverage feedback without asserting factual accuracy", async () => {
    const evaluator = new DeterministicMockEssayEvaluator();
    const input = {
      prompt: "Explain authority and review.",
      response: "A narrow scope should follow documented authority, with later review.",
      expectedKeyConcepts: ["documented authority", "narrow scope", "later review"],
      criteria: ["Use source concepts", "Explain relationships"],
    };
    const first = await evaluator.evaluate(input);
    const second = await evaluator.evaluate(input);
    expect(first).toEqual(second);
    expect(first.score).toBe(100);
    expect(first.rubricResults.method).toContain("factual accuracy requires independent review");
    expect(first.rubricResults.accuracy).toBeNull();
    expect(first.rubricResults.criteria).toEqual(input.criteria);
    expect(first.feedback).toContain("confirm accuracy");
  });

  it("gives constructive feedback for missing expected concepts", async () => {
    const result = await new DeterministicMockEssayEvaluator().evaluate({
      prompt: "Explain the procedure.",
      response: "I would review the result.",
      expectedKeyConcepts: ["documented authority", "narrow scope"],
      criteria: ["Use source concepts"],
    });
    expect(result.score).toBeLessThan(100);
    expect(result.feedback).toContain("documented authority");
    expect(result.rubricResults.relevance).toBe(0);
  });
});