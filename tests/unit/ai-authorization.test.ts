import { describe, expect, it } from "vitest";
import { getAiGenerationBlockReason, hasExternalAiConsent } from "../../src/lib/ai/authorization";
import { getAiConfiguration } from "../../src/lib/ai/provider";

describe("external AI authorization gate", () => {
  const configuration = getAiConfiguration({ AI_ENABLED: "false", AI_EXTERNAL_REQUESTS_ENABLED: "false" });

  it("requires an exact checked checkbox value for external data consent", () => {
    expect(hasExternalAiConsent("on")).toBe(true);
    expect(hasExternalAiConsent("true")).toBe(false);
    expect(hasExternalAiConsent("off")).toBe(false);
    expect(hasExternalAiConsent(null)).toBe(false);
  });

  it("blocks live provider generation when the default-off gates are closed", () => {
    expect(getAiGenerationBlockReason(configuration, false, true)).toMatch(/disabled/i);
    expect(getAiGenerationBlockReason({ ...configuration, enabled: true }, false, true)).toMatch(/external AI requests are disabled/i);
    expect(getAiGenerationBlockReason({ ...configuration, enabled: true, externalRequestsEnabled: true, primaryProvider: "groq", primaryModel: "openai/gpt-oss-20b", groqApiKey: "synthetic" }, false, true)).toMatch(/no Groq model.*no-cost/i);
  });

  it("allows only the isolated synthetic provider to bypass live provider and consent gates", () => {
    expect(getAiGenerationBlockReason(configuration, true, false)).toBeNull();
    expect(getAiGenerationBlockReason(configuration, false, false)).toMatch(/disabled/i);
  });
});
