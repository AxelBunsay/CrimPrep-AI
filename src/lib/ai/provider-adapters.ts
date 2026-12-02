import type { AiProvider, AiRequest, AiResponse } from "./provider";

export class AiProviderError extends Error {
  constructor(message: string, readonly kind: "authentication" | "rate_limit" | "timeout" | "transient" | "configuration" | "content") {
    super(message);
  }
}

export class GroqProvider implements AiProvider {
  readonly name = "groq";
  constructor(private readonly apiKey: string | undefined, private readonly model: string) {}
  isConfigured() { return Boolean(this.apiKey && this.model); }

  async complete(request: AiRequest): Promise<AiResponse> {
    if (!this.isConfigured()) throw new AiProviderError("Groq is not configured.", "configuration");
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        temperature: request.temperature ?? 0.2,
        max_tokens: request.maxTokens ?? 4000,
        response_format: { type: "json_object" },
      }),
      signal: request.signal,
    });

    if (response.status === 401 || response.status === 403) throw new AiProviderError("Groq authentication was rejected.", "authentication");
    if (response.status === 429) throw new AiProviderError(`Groq rate limit.${response.headers.get("retry-after") ? ` Retry-After: ${response.headers.get("retry-after")}` : ""}`, "rate_limit");
    if (!response.ok) throw new AiProviderError(`Groq request failed (${response.status}).`, response.status >= 500 ? "transient" : "content");

    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new AiProviderError("Groq returned no structured content.", "transient");
    return { content, provider: "groq", model: this.model };
  }
}

export class VerifiedDisabledProvider implements AiProvider {
  readonly name: string;
  constructor(name: string, private readonly reason: string) { this.name = name; }
  isConfigured() { return false; }
  async complete(): Promise<AiResponse> { throw new AiProviderError(this.reason, "configuration"); }
}
