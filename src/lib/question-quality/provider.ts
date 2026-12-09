import { validateQualityQuestion, type QualityPeer } from "./validation.ts";
export interface QuestionQualityProvider {
  readonly kind: "deterministic_local" | "external_disabled" | "test_mock";
  review(question: unknown, peers: QualityPeer[]): Promise<ReturnType<typeof validateQualityQuestion>>;
}
export class LocalQuestionQualityProvider implements QuestionQualityProvider {
  readonly kind = "deterministic_local";
  async review(question: unknown, peers: QualityPeer[]) { return validateQualityQuestion(question, peers); }
}
export class DisabledQuestionQualityProvider implements QuestionQualityProvider {
  readonly kind = "external_disabled";
  async review(): Promise<ReturnType<typeof validateQualityQuestion>> { throw new Error("External AI quality review is disabled; no provider request was made."); }
}
