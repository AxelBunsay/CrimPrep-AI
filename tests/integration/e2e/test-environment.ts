import { PHASE7_TEST_PROJECT_REF } from "../../../src/lib/ai/test-mock-gate";
import { assertNoTestingAdminCredentials } from "../../../scripts/phase11/testing-admin-contract";

assertNoTestingAdminCredentials(process.env);

const localUrl = "http://127.0.0.1:56001";
const localMode = process.env.PHASE11_LOCAL_E2E_ENABLED === "true";
const testUrl = localMode
  ? process.env.PHASE11_LOCAL_SUPABASE_URL ?? ""
  : process.env.PHASE7_TEST_SUPABASE_URL ?? "";
const publishableKey = localMode
  ? process.env.PHASE11_LOCAL_PUBLISHABLE_KEY ?? ""
  : process.env.PHASE7_TEST_PUBLISHABLE_KEY ?? "";
const serviceRoleKey = localMode
  ? process.env.PHASE11_LOCAL_SERVICE_ROLE_KEY ?? ""
  : process.env.PHASE7_TEST_SERVICE_ROLE_KEY ?? "";
const ownerAEmail = process.env.PHASE7_OWNER_A_EMAIL ?? "";
const ownerAPassword = process.env.PHASE7_OWNER_A_PASSWORD ?? "";
const ownerBEmail = process.env.PHASE7_OWNER_B_EMAIL ?? "";
const ownerBPassword = process.env.PHASE7_OWNER_B_PASSWORD ?? "";

let targetMatches = false;
try {
  const url = new URL(testUrl);
  targetMatches = localMode
    ? testUrl === localUrl
    : url.protocol === "https:" && url.hostname === `${PHASE7_TEST_PROJECT_REF}.supabase.co`;
} catch {
  targetMatches = false;
}

export const e2eTestEnvironment = {
  localMode,
  testUrl,
  publishableKey,
  serviceRoleKey,
  ownerAEmail,
  ownerAPassword,
  ownerBEmail,
  ownerBPassword,
  enabled: process.env.NODE_ENV !== "production"
    && process.env.AI_ENABLED === "false"
    && process.env.PHASE7_E2E_ENABLED === "true"
    && targetMatches
    && Boolean(publishableKey && serviceRoleKey && ownerAEmail && ownerAPassword && ownerBEmail && ownerBPassword),
};
