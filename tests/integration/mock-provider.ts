import type { AiProvider, AiRequest, AiResponse } from "../../src/lib/ai/provider";
import { AiProviderError } from "../../src/lib/ai/provider-adapters";
import { isPhase7MockGenerationAllowed } from "../../src/lib/ai/test-mock-gate";

export type MockProviderScenario = "success" | "failure" | "timeout";

export const testOnlySyntheticMaterial = {
  subjects: ["Synthetic Criminal Procedure"],
  text: "Synthetic lawful-search procedure requires documented authority, a narrow scope, and later judicial review. This is an educational mock source, not legal advice or a real statute.",
  pdfPages: [1, 2],
};

type PromptConfiguration = {
  format: "quiz" | "essay" | "mixed";
  objectiveCount: number;
  essayCount: number;
  objectiveTypes: string[];
  subjects?: string[];
  subjectArea?: { name: string };
  sourceChunks: Array<{ id: string; page: number | null; content: string }>;
};

export function createMockProviderResponse(configuration: PromptConfiguration): string {
  const chunks = configuration.sourceChunks;
  if (!chunks.length || chunks.some((chunk) => chunk.content.length < 1)) {
    throw new AiProviderError("Mock generation requires actual selected source chunks.", "content");
  }

  const objectiveQuestions = Array.from({ length: configuration.objectiveCount }, (_, index) => {
    const chunk = chunks[index % chunks.length];
    const type = configuration.objectiveTypes[index % Math.max(configuration.objectiveTypes.length, 1)] ?? "multiple_choice";
    const options = ["Documented authority", "Unrelated action", "No review"];
    return {
      id: crypto.randomUUID(),
      type,
      question: "According to the selected synthetic source, which procedure is supported?",
      options,
      correctAnswer: options[0],
      ...(type === "multiple_response" ? { correctAnswers: [options[0], options[1]] } : {}),
      acceptedAlternatives: ["A documented authority basis"],
      explanation: "The supplied synthetic source supports documented authority.",
      difficulty: "easy",
      subjectReference: configuration.subjects?.[0] ?? configuration.subjectArea?.name ?? "Synthetic study material",
      sourceChunkIds: [chunk.id],
      pdfPages: chunk.page === null ? [] : [chunk.page],
      flaggedAmbiguous: false,
    };
  });

  const essayQuestions = Array.from({ length: configuration.essayCount }, (_, index) => {
    const chunk = chunks[index % chunks.length];
    return {
      id: crypto.randomUUID(),
      prompt: "Explain the relationship between the concepts stated in the selected synthetic source.",
      expectedKeyConcepts: ["documented authority", "narrow scope", "review"],
      criteria: ["source-grounded concepts", "clear explanation", "accurate reasoning"],
      difficulty: "intermediate",
      sourceChunkIds: [chunk.id],
      pdfPages: chunk.page === null ? [] : [chunk.page],
    };
  });

  return JSON.stringify({ aiGenerated: true, objectiveQuestions, essayQuestions });
}

export class TestOnlyMockProvider implements AiProvider {
  readonly name = "test-mock";

  isConfigured(): boolean {
    return isPhase7MockGenerationAllowed();
  }

  async complete(request: AiRequest): Promise<AiResponse> {
    if (!isPhase7MockGenerationAllowed()) {
      throw new AiProviderError("Test mock provider is not authorized for this server/project.", "configuration");
    }

    const scenario = (process.env.AI_TEST_MOCK_SCENARIO ?? "success") as MockProviderScenario;
    if (scenario === "failure") throw new AiProviderError("Deterministic test mock failure.", "transient");
    if (scenario === "timeout") {
      await new Promise<never>((_, reject) => {
        if (request.signal?.aborted) reject(new AiProviderError("Mock request cancelled.", "timeout"));
        request.signal?.addEventListener("abort", () => reject(new AiProviderError("Mock request cancelled.", "timeout")), { once: true });
      });
    }

    const userMessage = request.messages.find((message) => message.role === "user")?.content;
    if (!userMessage) throw new AiProviderError("Mock request omitted generation configuration.", "content");

    let configuration: PromptConfiguration;
    try {
      configuration = JSON.parse(userMessage) as PromptConfiguration;
    } catch {
      throw new AiProviderError("Mock request configuration was not valid JSON.", "content");
    }

    return {
      content: createMockProviderResponse(configuration),
      provider: this.name,
      model: "synthetic-test-fixture-v1",
    };
  }
}
