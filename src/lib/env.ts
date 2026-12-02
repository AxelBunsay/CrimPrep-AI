import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  AI_ENABLED: z.enum(["true", "false"]).optional().default("false"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().optional().default(30000),
});

export const env = envSchema.parse(process.env);
export const isSupabaseConfigured = Boolean(env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
