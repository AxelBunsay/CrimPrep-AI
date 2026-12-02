import { getSupabaseConfig } from "../supabase/config";

export const PHASE7_TEST_PROJECT_REF = "wuotozejmcgnqclsdufx";

export function isPhase7MockGenerationAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === "production") return false;
  if (env.PLAYWRIGHT_TEST !== "true" || env.AI_TEST_MOCK_ENABLED !== "true") return false;
  if (env.AI_ENABLED !== "false" || env.AI_TEST_ALLOWED_PROJECT_REF !== PHASE7_TEST_PROJECT_REF) return false;
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return false;

  const config = getSupabaseConfig(env);
  if (!config) return false;

  try {
    const url = new URL(config.url);
    return url.protocol === "https:" && url.hostname.toLowerCase() === `${PHASE7_TEST_PROJECT_REF}.supabase.co`;
  } catch {
    return false;
  }
}
