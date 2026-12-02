export type MockProviderScenario = "pdf-only" | "text-only" | "combined" | "success" | "failure";

export const testOnlySyntheticMaterial = {
  subjects: ["Synthetic Criminal Procedure"],
  text: "Synthetic lawful-search procedure requires documented authority, a narrow scope, and later judicial review. This is an educational mock source, not legal advice or a real statute.",
  pdfPages: [1, 2],
};

export function createMockProviderResponse(scenario: MockProviderScenario) {
  if (process.env.NODE_ENV !== "test" && process.env.PLAYWRIGHT_TEST !== "true") {
    throw new Error("Mock provider is test-only and cannot run outside test environments.");
  }
  if (scenario === "failure") throw new Error("Deterministic mock provider failure.");

  const objective = {
    id: "550e8400-e29b-41d4-a716-446655440010",
    type: "multiple_choice",
    question: "What should lawful procedure include according to the synthetic source?",
    options: ["Documented authority", "Unrelated force", "No review"],
    correctAnswer: "Documented authority",
    acceptedAlternatives: ["A documented authority basis"],
    explanation: "The synthetic source says documented authority is required.",
    difficulty: "easy",
    subjectReference: "Synthetic Criminal Procedure",
    sourceChunkIds: ["550e8400-e29b-41d4-a716-446655440011"],
    pdfPages: scenario === "text-only" ? [] : [1],
    flaggedAmbiguous: false,
  };

  const essay = {
    id: "550e8400-e29b-41d4-a716-446655440012",
    prompt: "Explain the relationship between authority, scope, and review in the synthetic procedure.",
    expectedKeyConcepts: ["documented authority", "narrow scope", "judicial review"],
    criteria: ["accurate concepts", "clear distinction", "source-grounded reasoning"],
    difficulty: "intermediate",
    sourceChunkIds: ["550e8400-e29b-41d4-a716-446655440011"],
    pdfPages: scenario === "text-only" ? [] : [1, 2],
  };

  return JSON.stringify({
    aiGenerated: true,
    objectiveQuestions: scenario === "text-only" || scenario === "pdf-only" ? [objective] : [objective],
    essayQuestions: scenario === "text-only" || scenario === "combined" ? [essay] : [],
  });
}
