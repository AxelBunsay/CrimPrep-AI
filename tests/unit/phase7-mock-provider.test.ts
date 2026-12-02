import { afterEach, describe, expect, it, vi } from "vitest";
import { isPhase7MockGenerationAllowed, PHASE7_TEST_PROJECT_REF } from "../../src/lib/ai/test-mock-gate";
import { TestOnlyMockProvider } from "../integration/mock-provider";
import type { AiRequest } from "../../src/lib/ai/provider";

const validEnvironment = {
  NODE_ENV: "development",
  PLAYWRIGHT_TEST: "true",
  AI_TEST_MOCK_ENABLED: "true",
  AI_ENABLED: "false",
  AI_TEST_ALLOWED_PROJECT_REF: PHASE7_TEST_PROJECT_REF,
  NEXT_PUBLIC_SUPABASE_URL: `https://${PHASE7_TEST_PROJECT_REF}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-placeholder",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-placeholder",
};

const requestFor = (format: "quiz" | "essay" | "mixed"): AiRequest => ({
  messages: [
    { role: "system", content: "Use only selected test source." },
    { role: "user", content: JSON.stringify({
      format,
      objectiveCount: format === "essay" ? 0 : 2,
      essayCount: format === "quiz" ? 0 : 1,
      objectiveTypes: ["multiple_choice"],
      subjects: ["Synthetic Criminal Procedure"],
      sourceChunks: [
        { id: "550e8400-e29b-41d4-a716-446655440011", page: null, content: "Synthetic text source states a lawful process requires a narrow scope and documented authority." },
        { id: "550e8400-e29b-41d4-a716-446655440012", page: 4, content: "Synthetic PDF page covers review procedures." },
      ],
    }) },
  ],
});

describe("Phase 7 mock provider isolation", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("allows only explicit non-production test configuration for the exact project", () => {
    vi.stubEnv("NODE_ENV", validEnvironment.NODE_ENV);
    vi.stubEnv("PLAYWRIGHT_TEST", validEnvironment.PLAYWRIGHT_TEST);
    vi.stubEnv("AI_TEST_MOCK_ENABLED", validEnvironment.AI_TEST_MOCK_ENABLED);
    vi.stubEnv("AI_ENABLED", validEnvironment.AI_ENABLED);
    vi.stubEnv("AI_TEST_ALLOWED_PROJECT_REF", validEnvironment.AI_TEST_ALLOWED_PROJECT_REF);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", validEnvironment.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", validEnvironment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", validEnvironment.SUPABASE_SERVICE_ROLE_KEY);
    expect(isPhase7MockGenerationAllowed()).toBe(true);
  });

  it("rejects production, wrong database, missing service role, and enabled external AI", () => {
    for (const [name, value] of Object.entries(validEnvironment)) vi.stubEnv(name, value);
    vi.stubEnv("NODE_ENV", "production");
    expect(isPhase7MockGenerationAllowed()).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://different-project.supabase.co");
    expect(isPhase7MockGenerationAllowed()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", validEnvironment.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(isPhase7MockGenerationAllowed()).toBe(false);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", validEnvironment.SUPABASE_SERVICE_ROLE_KEY);
    vi.stubEnv("AI_ENABLED", "true");
    expect(isPhase7MockGenerationAllowed()).toBe(false);
  });

  it.each(["quiz", "essay", "mixed"] as const)("creates source-matched %s response with protected answer data separated by caller", async (format) => {
    for (const [name, value] of Object.entries(validEnvironment)) vi.stubEnv(name, value);
    const provider = new TestOnlyMockProvider();
    const response = await provider.complete(requestFor(format));
    const parsed = JSON.parse(response.content) as {
      objectiveQuestions: Array<{ sourceChunkIds: string[]; pdfPages: number[] }>;
      essayQuestions: Array<{ sourceChunkIds: string[]; pdfPages: number[] }>;
    };
    expect(parsed.objectiveQuestions).toHaveLength(format === "essay" ? 0 : 2);
    expect(parsed.essayQuestions).toHaveLength(format === "quiz" ? 0 : 1);
    for (const question of [...parsed.objectiveQuestions, ...parsed.essayQuestions]) {
      expect(["550e8400-e29b-41d4-a716-446655440011", "550e8400-e29b-41d4-a716-446655440012"]).toContain(question.sourceChunkIds[0]);
    }
    const textSourcedQuestion = [...parsed.objectiveQuestions, ...parsed.essayQuestions]
      .find((question) => question.sourceChunkIds[0].endsWith("11"));
    expect(textSourcedQuestion?.pdfPages).toEqual([]);
  });

  it("fails deterministically for provider failure and aborts timeout requests", async () => {
    for (const [name, value] of Object.entries(validEnvironment)) vi.stubEnv(name, value);
    vi.stubEnv("AI_TEST_MOCK_SCENARIO", "failure");
    await expect(new TestOnlyMockProvider().complete(requestFor("quiz"))).rejects.toThrow("Deterministic test mock failure");

    vi.stubEnv("AI_TEST_MOCK_SCENARIO", "timeout");
    const controller = new AbortController();
    const pending = new TestOnlyMockProvider().complete({ ...requestFor("quiz"), signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow("Mock request cancelled");
  });
});
