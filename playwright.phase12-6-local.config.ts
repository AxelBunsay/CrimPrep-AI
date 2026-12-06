import { defineConfig, devices } from "@playwright/test";
if (process.env.PHASE126_LOCAL_TEST !== "true" || process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:56001" || !process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.AI_ENABLED !== "false") throw new Error("Phase 12.6 tests require explicit local-only configuration.");
const normalServer = process.env.PHASE126_NORMAL_SERVER === "true";
export default defineConfig({
  testDir: "./tests/e2e", testMatch: "phase12-6-local.spec.ts", workers: 1, timeout: 120000, reporter: "list",
  use: {baseURL: normalServer ? "http://127.0.0.1:3000" : "http://127.0.0.1:3103", ...devices["Desktop Chrome"], trace: "off", screenshot: "off", video: "off"},
  webServer: normalServer ? undefined : {command: "npm run dev -- --port 3103", url: "http://127.0.0.1:3103", reuseExistingServer: false, timeout: 120000, env: { PLAYWRIGHT_TEST: "true" }},
});
