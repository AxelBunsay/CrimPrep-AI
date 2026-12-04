import { getSupabaseConfig } from "../supabase/config";

export const PHASE7_TEST_PROJECT_REF = "wuotozejmcgnqclsdufx";
const PHASE11_LOCAL_SUPABASE_URL = "http://127.0.0.1:56001";

export function isPhase7MockGenerationAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === "production") return false;
  if (env.PLAYWRIGHT_TEST !== "true" || env.AI_TEST_MOCK_ENABLED !== "true") return false;
  if (env.AI_ENABLED !== "false") return false;
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return false;

  const config = getSupabaseConfig(env);
  if (!config) return false;

  try {
    const url = new URL(config.url);
    const testingProjectAllowed = env.AI_TEST_ALLOWED_PROJECT_REF === PHASE7_TEST_PROJECT_REF
      && url.protocol === "https:"
      && url.hostname.toLowerCase() === `${PHASE7_TEST_PROJECT_REF}.supabase.co`;
    const phase11LocalAllowed = env.PHASE11_LOCAL_E2E_ENABLED === "true"
      && config.url === PHASE11_LOCAL_SUPABASE_URL;
    return testingProjectAllowed || phase11LocalAllowed;
  } catch {
    return false;
  }
}
