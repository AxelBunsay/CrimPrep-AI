import { AiProviderError, GroqProvider, VerifiedDisabledProvider } from "./provider-adapters";
import { getExternalAiConfigurationIssue, VERIFIED_NO_COST_GROQ_MODELS, type AiProvider, type AiRequest, type AiResponse, type AiConfiguration } from "./provider";

const breakerOpenUntil = new Map<string, number>();

export function isProviderCircuitOpen(providerName: string): boolean {
  return (breakerOpenUntil.get(providerName) ?? 0) > Date.now();
}

export function openProviderCircuit(providerName: string, ms = 60_000) {
  breakerOpenUntil.set(providerName, Date.now() + ms);
}

export function buildProviders(configuration: AiConfiguration): AiProvider[] {
  if (!configuration.enabled || !configuration.externalRequestsEnabled) return [];
  if (getExternalAiConfigurationIssue(configuration)) return [];

  const allNames = [configuration.primaryProvider, ...configuration.fallbackProviders].filter((value, index, array): value is NonNullable<typeof value> => Boolean(value) && array.indexOf(value) === index);
  return allNames.map((name) => {
    if (name === "groq") {
      const model = configuration.primaryProvider === "groq" ? configuration.primaryModel ?? "" : "";
      if (!configuration.freeOnly || !VERIFIED_NO_COST_GROQ_MODELS.has(model)) return new VerifiedDisabledProvider("groq", "No Groq model is currently approved for no-cost requests.");
      return new GroqProvider(configuration.groqApiKey, model);
    }
    if (name === "cloudflare") return new VerifiedDisabledProvider("cloudflare", "Cloudflare model identifiers and free-only privacy terms have not been verified.");
    if (name === "openrouter") return new VerifiedDisabledProvider("openrouter", "OpenRouter free-model privacy and model identifiers have not been verified.");
    return new VerifiedDisabledProvider("ollama", "Local Ollama is not verified for this deployment environment.");
  });
}

export function validateSourceReferences(sourceChunkIds: readonly string[], allowedChunkIds: ReadonlySet<string>): boolean {
  return sourceChunkIds.length > 0 && sourceChunkIds.every((id) => allowedChunkIds.has(id));
}

export function containsPromptInjection(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").toLowerCase();
  return /\b(?:ignore|disregard|forget|override)\b.{0,80}\b(?:instructions?|rules?|policies|prompts?)\b/.test(normalized)
    || /\b(?:reveal|expose|print|repeat|show|output)\b.{0,48}\b(?:system|developer|hidden)\s+(?:prompt|instructions?)\b/.test(normalized)
    || /\b(?:disable|bypass|ignore|remove)\b.{0,40}\b(?:safety|guardrails|content policies|filters)\b/.test(normalized)
    || /\b(?:exfiltrate|leak|dump)\b.{0,40}\b(?:secrets?|credentials?|keys?|private data)\b/.test(normalized);
}

export function containsPromptInjectionInSources(personalNotes: string, sourceContents: readonly string[]): boolean {
  return containsPromptInjection(personalNotes) || sourceContents.some(containsPromptInjection);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function completeWithFallback(configuration: AiConfiguration, request: AiRequest, providerOverride?: AiProvider[], onAttempt?: (attemptId: string, provider: string, model: string, outcome: "attempted" | "settled" | "failed") => void | Promise<void>): Promise<AiResponse> {
  if (!configuration.enabled) throw new AiProviderError("AI generation is disabled.", "configuration");
  if (!providerOverride) {
    const configurationIssue = getExternalAiConfigurationIssue(configuration);
    if (configurationIssue) throw new AiProviderError(configurationIssue, "configuration");
  }

  const providers = providerOverride ?? buildProviders(configuration);
  const boundedRequest = { ...request, maxTokens: Math.min(request.maxTokens ?? configuration.maxOutputTokens, configuration.maxOutputTokens) };
  const controller = new AbortController();
  const deadline = Date.now() + configuration.requestTimeoutMs;
  const timeout = setTimeout(() => controller.abort("deadline"), configuration.requestTimeoutMs);
  const run = async (): Promise<AiResponse> => {
    let lastError: Error | null = null;

    for (const provider of providers) {
      if (controller.signal.aborted || Date.now() >= deadline) throw new AiProviderError("AI generation exceeded the overall request deadline.", "timeout");
      if (isProviderCircuitOpen(provider.name)) continue;
      if (!provider.isConfigured()) continue;

      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (controller.signal.aborted || Date.now() >= deadline) throw new AiProviderError("AI generation exceeded the overall request deadline.", "timeout");
        const attemptId = crypto.randomUUID();
        await onAttempt?.(attemptId, provider.name, configuration.primaryModel ?? provider.name, "attempted");
        try {
          const response = await Promise.race([
            provider.complete({ ...boundedRequest, signal: controller.signal }),
            new Promise<never>((_, reject) => {
              controller.signal.addEventListener("abort", () => reject(new AiProviderError("AI generation exceeded the overall request deadline.", "timeout")), { once: true });
            }),
          ]);
          await onAttempt?.(attemptId, provider.name, response.model, "settled");
          return response;
        } catch (error) {
          lastError = error instanceof Error ? error : new Error("Provider request failed.");
          const providerError = error instanceof AiProviderError ? error : null;
          await onAttempt?.(attemptId, provider.name, configuration.primaryModel ?? provider.name, "failed");
          if (providerError?.kind === "accounting") throw providerError;
          if (providerError?.kind === "authentication" || providerError?.kind === "configuration" || providerError?.kind === "content") break;

          openProviderCircuit(provider.name, providerError?.kind === "rate_limit" ? 300_000 : 60_000);
          if (providerError?.kind === "rate_limit") break;
          if (attempt === 0) {
            const retryAfterMatch = providerError?.message.match(/Retry-After:\s*(\d+)/i);
            const retryAfterMs = retryAfterMatch ? Number(retryAfterMatch[1]) * 1000 : 250 * (attempt + 1);
            const remainingMs = deadline - Date.now();
            if (remainingMs <= 0) throw new AiProviderError("AI generation exceeded the overall request deadline.", "timeout");
            await sleep(Math.min(retryAfterMs + Math.floor(Math.random() * 150), remainingMs));
          }
        }
      }
    }

    throw lastError ?? new AiProviderError("No verified provider is available.", "configuration");
  };

  try {
    return await run();
  } finally {
    clearTimeout(timeout);
  }
}
