import { describe, expect, it } from "vitest";
import { env } from "../../src/lib/env";

describe("environment validation", () => {
  it("defaults live AI integrations to disabled", () => expect(env.AI_ENABLED).toBe("false"));
  it("provides a positive request timeout", () => expect(env.AI_REQUEST_TIMEOUT_MS).toBeGreaterThan(0));
});
