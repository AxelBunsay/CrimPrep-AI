import { describe, expect, it } from "vitest";
import { env } from "../../src/lib/env";

describe("environment validation", () => {
  it("defaults live AI integrations to disabled", () => expect(env.AI_ENABLED).toBe("false"));
  it("defaults external AI requests to disabled", () => expect(env.AI_EXTERNAL_REQUESTS_ENABLED).toBe("false"));
  it("limits provider output tokens to the configured safety ceiling", () => expect(env.AI_MAX_OUTPUT_TOKENS).toBeLessThanOrEqual(6000));
  it("provides a positive request timeout", () => expect(env.AI_REQUEST_TIMEOUT_MS).toBeGreaterThan(0));
});
