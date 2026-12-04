import { defineConfig, devices } from "@playwright/test";
import { createRequire } from "node:module";
import { createTestingAppEnvironmentOverrides } from "./scripts/phase11/testing-admin-contract";

const { loadEnvConfig } = createRequire(import.meta.url)("@next/env");
loadEnvConfig(process.cwd());

const expectedProjectRef = "wuotozejmcgnqclsdufx";
const testUrl = process.env.PHASE7_TEST_SUPABASE_URL;
let projectMatches = false;
try {
  const parsed = new URL(testUrl ?? "");
  projectMatches = parsed.protocol === "https:" && parsed.hostname === `${expectedProjectRef}.supabase.co`;
} catch {}

const ready = process.env.NODE_ENV !== "production"
  && process.env.AI_ENABLED === "false"
  && process.env.PHASE7_E2E_ENABLED === "true"
  && projectMatches
  && Boolean(process.env.PHASE7_TEST_PUBLISHABLE_KEY)
  && Boolean(process.env.PHASE7_TEST_SERVICE_ROLE_KEY)
  && Boolean(process.env.PHASE7_OWNER_A_EMAIL)
  && Boolean(process.env.PHASE7_OWNER_A_PASSWORD)
  && Boolean(process.env.PHASE7_OWNER_B_EMAIL)
  && Boolean(process.env.PHASE7_OWNER_B_PASSWORD);

export default defineConfig({
  testDir: "./tests/integration/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3101",
    trace: "off",
    video: "off",
    screenshot: "off",
    ...devices["Desktop Chrome"],
  },
  webServer: ready ? {
    command: "npm run dev -- --port 3101",
    url: "http://127.0.0.1:3101",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: testUrl!,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.PHASE7_TEST_PUBLISHABLE_KEY!,
      SUPABASE_SERVICE_ROLE_KEY: process.env.PHASE7_TEST_SERVICE_ROLE_KEY!,
      GROQ_API_KEY: "",
      CLOUDFLARE_API_TOKEN: "",
      OPENROUTER_API_KEY: "",
      AI_ENABLED: "false",
      AI_FREE_ONLY: "true",
      AI_TEST_MOCK_ENABLED: "true",
      AI_TEST_ALLOWED_PROJECT_REF: expectedProjectRef,
      PLAYWRIGHT_TEST: "true",
      AI_TEST_MOCK_SCENARIO: process.env.PHASE7_TEST_MOCK_SCENARIO ?? "success",
      AI_REQUEST_TIMEOUT_MS: process.env.PHASE7_TEST_MOCK_SCENARIO === "timeout"
        ? "5000"
        : process.env.PHASE7_TEST_TIMEOUT_MS ?? "30000",
      PHASE11_TESTING_ADMIN_APPROVED: "",
      PHASE11_TESTING_ADMIN_AUTH_KEY: "",
      PHASE11_TESTING_ADMIN_DATABASE_URL: "",
      PHASE11_TESTING_ADMIN_SSLROOTCERT: "",
      PHASE11_TESTING_PROJECT_REF: "",
      PHASE11_TESTING_SUPABASE_URL: "",
      PHASE11_TESTING_OWNER_A_PASSWORD: "",
      PHASE11_TESTING_OWNER_B_PASSWORD: "",
      PHASE11_TESTING_COORDINATOR_ENABLED: "",
      PHASE11_TESTING_COORDINATOR_URL: "",
      PHASE11_TESTING_COORDINATOR_TOKEN: "",
      PHASE11_TESTING_RUN_ID: "",
      ...createTestingAppEnvironmentOverrides(process.env),
    },
  } : undefined,
});
