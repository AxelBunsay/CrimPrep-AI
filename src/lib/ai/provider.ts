import { z } from "zod";

export interface AiRequest {
  messages: ReadonlyArray<{ role: "system" | "user" | "assistant"; content: string }>;
  signal?: AbortSignal;
  temperature?: number;
  maxTokens?: number;
}
export interface AiResponse { content: string; provider: string; model: string; }
export interface AiProvider {
  readonly name: string;
  isConfigured(): boolean;
  complete(request: AiRequest): Promise<AiResponse>;
  stream?(request: AiRequest): AsyncIterable<string>;
}

export const aiConfigurationSchema = z.object({
  enabled: z.boolean(),
  externalRequestsEnabled: z.boolean().default(false),
  freeOnly: z.boolean(),
  primaryProvider: z.enum(["groq", "cloudflare", "openrouter", "ollama"]).optional(),
  primaryModel: z.string().trim().min(1).optional(),
  fallbackProviders: z.array(z.enum(["groq", "cloudflare", "openrouter", "ollama"])).default([]),
  requestTimeoutMs: z.number().int().min(1000).max(120000),
  maxOutputTokens: z.number().int().min(1).max(6000).default(6000),
  groqApiKey: z.string().optional(),
  cloudflareAccountId: z.string().optional(),
  cloudflareApiToken: z.string().optional(),
  openRouterApiKey: z.string().optional(),
  ollamaBaseUrl: z.string().optional(),
  ollamaModel: z.string().optional(),
  appQuotaPerHour: z.number().int().min(1).max(1000).default(20),
  userQuotaPerHour: z.number().int().min(1).max(100).default(5),
});

export type AiConfiguration = z.infer<typeof aiConfigurationSchema>;

// No Groq model is allowlisted until the current account's no-cost eligibility is verified.
export const VERIFIED_NO_COST_GROQ_MODELS = new Set<string>();

export function getAiConfiguration(env: Record<string, string | undefined> = process.env): AiConfiguration {
  const fallbackProviders = (env.AI_FALLBACK_PROVIDERS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const parseBoolean = (name: string, fallback: "true" | "false") => {
    const value = env[name] ?? fallback;
    if (value !== "true" && value !== "false") throw new Error(`${name} must be exactly true or false.`);
    return value === "true";
  };

  return aiConfigurationSchema.parse({
    enabled: parseBoolean("AI_ENABLED", "false"),
    externalRequestsEnabled: parseBoolean("AI_EXTERNAL_REQUESTS_ENABLED", "false"),
    freeOnly: parseBoolean("AI_FREE_ONLY", "true"),
    primaryProvider: env.AI_PRIMARY_PROVIDER || undefined,
    primaryModel: env.AI_PRIMARY_MODEL || undefined,
    fallbackProviders,
    requestTimeoutMs: Number(env.AI_REQUEST_TIMEOUT_MS ?? 30000),
    maxOutputTokens: Number(env.AI_MAX_OUTPUT_TOKENS ?? 6000),
    groqApiKey: env.GROQ_API_KEY || undefined,
    cloudflareAccountId: env.CLOUDFLARE_ACCOUNT_ID || undefined,
    cloudflareApiToken: env.CLOUDFLARE_API_TOKEN || undefined,
    openRouterApiKey: env.OPENROUTER_API_KEY || undefined,
    ollamaBaseUrl: env.OLLAMA_BASE_URL || undefined,
    ollamaModel: env.OLLAMA_MODEL || undefined,
    appQuotaPerHour: Number(env.AI_APP_QUOTA_PER_HOUR ?? 20),
    userQuotaPerHour: Number(env.AI_USER_QUOTA_PER_HOUR ?? 5),
  });
}

export function getExternalAiConfigurationIssue(configuration: AiConfiguration): string | null {
  if (!configuration.enabled) return "AI generation is disabled.";
  if (!configuration.externalRequestsEnabled) return "External AI requests are disabled.";
  if (!configuration.freeOnly) return "Paid AI requests are not authorized for this deployment.";
  if (configuration.fallbackProviders.length) return "Provider fallbacks are not configured for this deployment.";
  if (configuration.primaryProvider !== "groq") return "Only the Groq adapter is implemented; other providers remain disabled.";
  if (!configuration.primaryModel) return "A verified Groq model is not configured.";
  if (!VERIFIED_NO_COST_GROQ_MODELS.has(configuration.primaryModel)) return "No Groq model is currently verified as no-cost for this application.";
  if (!configuration.groqApiKey) return "The server-side Groq key is not configured.";
  return null;
}
