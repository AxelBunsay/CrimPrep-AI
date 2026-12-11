import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  AI_ENABLED: z.enum(["true", "false"]).optional().default("false"),
  AI_EXTERNAL_REQUESTS_ENABLED: z.enum(["true", "false"]).optional().default("false"),
  AI_FREE_ONLY: z.enum(["true", "false"]).optional().default("true"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).optional().default(30000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(1).max(6000).optional().default(6000),
  AI_APP_QUOTA_PER_HOUR: z.coerce.number().int().min(1).max(1000).optional().default(20),
  AI_USER_QUOTA_PER_HOUR: z.coerce.number().int().min(1).max(100).optional().default(5),
});

export const env = envSchema.parse(process.env);
export const isSupabaseConfigured = Boolean(env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
