import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

import { createClient } from "@supabase/supabase-js";
import { createE2ETestAdmin } from "../integration/e2e/phase11-local-admin";

const initialEnvironment = {
  localGate: process.env.PHASE11_LOCAL_E2E_ENABLED,
  aiEnabled: process.env.AI_ENABLED,
};

afterEach(() => {
  if (initialEnvironment.localGate === undefined) {
    delete process.env.PHASE11_LOCAL_E2E_ENABLED;
  } else {
    process.env.PHASE11_LOCAL_E2E_ENABLED = initialEnvironment.localGate;
  }
  if (initialEnvironment.aiEnabled === undefined) {
    delete process.env.AI_ENABLED;
  } else {
    process.env.AI_ENABLED = initialEnvironment.aiEnabled;
  }
  vi.clearAllMocks();
});

describe("Phase 11 E2E administration boundary", () => {
  it("refuses a remote endpoint even when the local gate is enabled", () => {
    process.env.PHASE11_LOCAL_E2E_ENABLED = "true";
    process.env.AI_ENABLED = "false";

    expect(() => createE2ETestAdmin(
      "https://testing.example.supabase.co",
      "synthetic-publishable-key",
      "synthetic-runtime-service-role-key",
    )).toThrow("Privileged E2E administration is local-only");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("refuses local administration when the explicit local gate is disabled", () => {
    process.env.PHASE11_LOCAL_E2E_ENABLED = "false";
    process.env.AI_ENABLED = "false";

    expect(() => createE2ETestAdmin(
      "http://127.0.0.1:56001",
      "synthetic-publishable-key",
      "synthetic-runtime-service-role-key",
    )).toThrow("Privileged E2E administration is local-only");
    expect(createClient).not.toHaveBeenCalled();
  });
});
