import { z } from "zod";

export interface AiRequest {
  messages: ReadonlyArray<{ role: "system" | "user" | "assistant"; content: string }>;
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
export const aiEnabledSchema = z.object({ enabled: z.boolean(), primaryProvider: z.string().optional(), fallbackProvider: z.string().optional() });
export function getAiConfiguration() {
  return aiEnabledSchema.parse({ enabled: process.env.AI_ENABLED === "true", primaryProvider: process.env.AI_PRIMARY_PROVIDER || undefined, fallbackProvider: process.env.AI_FALLBACK_PROVIDER || undefined });
}
