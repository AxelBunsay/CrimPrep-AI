import { defineConfig, devices } from "@playwright/test";
import { createTestingAppEnvironmentOverrides } from "./scripts/phase11/testing-admin-contract";

const localUrl = "http://127.0.0.1:56001";
const supabaseUrl = process.env.PHASE11_LOCAL_SUPABASE_URL;
const publishableKey = process.env.PHASE11_LOCAL_PUBLISHABLE_KEY;
const serviceRoleKey = process.env.PHASE11_LOCAL_SERVICE_ROLE_KEY;
const ownerAEmail = process.env.PHASE7_OWNER_A_EMAIL;
const ownerAPassword = process.env.PHASE7_OWNER_A_PASSWORD;
const ownerBEmail = process.env.PHASE7_OWNER_B_EMAIL;
const ownerBPassword = process.env.PHASE7_OWNER_B_PASSWORD;

if (process.env.PHASE11_LOCAL_E2E_ENABLED !== "true"
  || process.env.AI_ENABLED !== "false"
  || supabaseUrl !== localUrl
  || !publishableKey
  || !serviceRoleKey
  || !ownerAEmail
  || !ownerAPassword
  || !ownerBEmail
  || !ownerBPassword) {
  throw new Error("Phase 11 local Playwright requires explicit local credentials, two synthetic owners, and AI_ENABLED=false.");
}

export default defineConfig({
  testDir: "./tests",
  testMatch: ["**/e2e/**/*.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: "list",
  globalSetup: "./tests/integration/e2e/phase11-local-global-setup.ts",
  use: {
    baseURL: "http://127.0.0.1:3102",
    trace: "off",
    video: "off",
    screenshot: "off",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run dev -- --port 3102",
    url: "http://127.0.0.1:3102",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: localUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
      GROQ_API_KEY: "",
      CLOUDFLARE_API_TOKEN: "",
      OPENROUTER_API_KEY: "",
      AI_ENABLED: "false",
      AI_FREE_ONLY: "true",
      AI_TEST_MOCK_ENABLED: "true",
      AI_TEST_ALLOWED_PROJECT_REF: "",
      PLAYWRIGHT_TEST: "true",
      AI_TEST_MOCK_SCENARIO: process.env.PHASE7_TEST_MOCK_SCENARIO ?? "success",
      AI_REQUEST_TIMEOUT_MS: process.env.PHASE7_TEST_MOCK_SCENARIO === "timeout"
        ? "5000"
        : process.env.PHASE7_TEST_TIMEOUT_MS ?? "30000",
      PHASE11_LOCAL_E2E_ENABLED: "true",
      PHASE11_LOCAL_SUPABASE_URL: localUrl,
      PHASE11_LOCAL_PUBLISHABLE_KEY: "",
      PHASE11_LOCAL_SERVICE_ROLE_KEY: "",
      PHASE7_E2E_ENABLED: "",
      PHASE8_E2E_ENABLED: "",
      PHASE7_TEST_SUPABASE_URL: "",
      PHASE7_TEST_PUBLISHABLE_KEY: "",
      PHASE7_TEST_SERVICE_ROLE_KEY: "",
      PHASE7_OWNER_A_EMAIL: "",
      PHASE7_OWNER_A_PASSWORD: "",
      PHASE7_OWNER_B_EMAIL: "",
      PHASE7_OWNER_B_PASSWORD: "",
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
    timeout: 120_000,
  },
});
