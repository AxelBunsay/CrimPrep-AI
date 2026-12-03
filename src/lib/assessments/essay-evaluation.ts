import { normalizeAssessmentText } from "./scoring";

export type EssayEvaluationInput = {
  prompt: string;
  response: string;
  expectedKeyConcepts: string[];
  criteria: string[];
};

export type EssayEvaluationResult = {
  score: number;
  rubricResults: {
    relevance: number;
    conceptCoverage: number;
    completeness: number;
    accuracy: null;
    criteria: string[];
    method: string;
  };
  feedback: string;
};

export interface EssayEvaluator {
  readonly kind: "deterministic_mock" | "provider";
  evaluate(input: EssayEvaluationInput): Promise<EssayEvaluationResult>;
}

export class DeterministicMockEssayEvaluator implements EssayEvaluator {
  readonly kind = "deterministic_mock" as const;

  async evaluate(input: EssayEvaluationInput): Promise<EssayEvaluationResult> {
    const response = normalizeAssessmentText(input.response);
    const concepts = input.expectedKeyConcepts.map(normalizeAssessmentText).filter(Boolean);
    const covered = concepts.filter((concept) => response.includes(concept));
    const coverage = concepts.length ? Math.round((covered.length / concepts.length) * 100) : 0;
    const relevance = response.length >= 40 && covered.length > 0 ? Math.min(100, 50 + coverage / 2) : 0;
    const completeness = coverage;
    const score = Math.round((relevance + coverage + completeness) / 3);
    const missing = input.expectedKeyConcepts.filter((concept) => !response.includes(normalizeAssessmentText(concept)));
    const feedback = missing.length
      ? `This practice check found ${covered.length} of ${concepts.length} expected key concepts. Revisit the source and consider addressing: ${missing.slice(0, 4).join(", ")}. This mock does not verify factual accuracy.`
      : `This practice check found all ${concepts.length} expected key concepts. Review the source to confirm accuracy and support each point with evidence.`;

    return {
      score,
      rubricResults: {
        relevance,
        conceptCoverage: coverage,
        completeness,
        accuracy: null,
        criteria: [...input.criteria],
        method: "Deterministic phrase coverage only; factual accuracy requires independent review.",
      },
      feedback,
    };
  }
}