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
  freeOnly: z.boolean(),
  primaryProvider: z.enum(["groq", "cloudflare", "openrouter", "ollama"]).optional(),
  primaryModel: z.string().trim().min(1).optional(),
  fallbackProviders: z.array(z.enum(["groq", "cloudflare", "openrouter", "ollama"])).default([]),
  requestTimeoutMs: z.number().int().min(1000).max(120000),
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

export function getAiConfiguration(): AiConfiguration {
  const fallbackProviders = (process.env.AI_FALLBACK_PROVIDERS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is "groq" | "cloudflare" | "openrouter" | "ollama" =>
      ["groq", "cloudflare", "openrouter", "ollama"].includes(value));

  return aiConfigurationSchema.parse({
    enabled: process.env.AI_ENABLED === "true",
    freeOnly: process.env.AI_FREE_ONLY !== "false",
    primaryProvider: process.env.AI_PRIMARY_PROVIDER || undefined,
    primaryModel: process.env.AI_PRIMARY_MODEL || undefined,
    fallbackProviders,
    requestTimeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 30000),
    groqApiKey: process.env.GROQ_API_KEY || undefined,
    cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || undefined,
    cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || undefined,
    openRouterApiKey: process.env.OPENROUTER_API_KEY || undefined,
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || undefined,
    ollamaModel: process.env.OLLAMA_MODEL || undefined,
    appQuotaPerHour: Number(process.env.AI_APP_QUOTA_PER_HOUR ?? 20),
    userQuotaPerHour: Number(process.env.AI_USER_QUOTA_PER_HOUR ?? 5),
  });
}
