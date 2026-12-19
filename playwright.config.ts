import { defineConfig, devices } from "@playwright/test";

const phase127Fresh = process.env.PHASE127_FRESH_TEST === "true";
const appPort = phase127Fresh ? "3001" : "3000";
const baseURL = `http://127.0.0.1:${appPort}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `npm run dev -- ${phase127Fresh ? "--webpack " : ""}-p ${appPort} -H 127.0.0.1`, url: baseURL, reuseExistingServer: true },
});
