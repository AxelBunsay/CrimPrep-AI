import type { AiProvider, AiRequest, AiResponse } from "./provider";

export class AiProviderError extends Error {
  constructor(message: string, readonly kind: "authentication" | "rate_limit" | "timeout" | "transient" | "configuration" | "content" | "accounting") {
    super(message);
  }
}

async function readBoundedResponseText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new AiProviderError("Groq response exceeded the configured response size limit.", "content");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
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

    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > 128_000) throw new AiProviderError("Groq response exceeded the configured response size limit.", "content");
    let payload: { choices?: Array<{ message?: { content?: string | null } }> };
    try {
      const body = await readBoundedResponseText(response, 128_000);
      payload = JSON.parse(body) as typeof payload;
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
      throw new AiProviderError("Groq returned an invalid response body.", "content");
    }
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new AiProviderError("Groq returned no structured content.", "content");
    return { content, provider: "groq", model: this.model };
  }
}

export class VerifiedDisabledProvider implements AiProvider {
  readonly name: string;
  constructor(name: string, private readonly reason: string) { this.name = name; }
  isConfigured() { return false; }
  async complete(): Promise<AiResponse> { throw new AiProviderError(this.reason, "configuration"); }
}
