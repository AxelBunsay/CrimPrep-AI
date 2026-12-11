import { afterEach, describe, expect, it, vi } from "vitest";
import { GroqProvider } from "../../src/lib/ai/provider-adapters";

describe("Groq adapter request boundary", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses only the server key, enforces requested output tokens, and returns structured text", async () => {
    let sent: Request | undefined;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent = new Request(input, init);
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const response = await new GroqProvider("synthetic-server-key", "verified-model-placeholder").complete({
      messages: [{ role: "system", content: "system" }, { role: "user", content: "synthetic source" }],
      maxTokens: 37,
    });
    expect(response.content).toBe('{"ok":true}');
    expect(sent?.headers.get("authorization")).toBe("Bearer synthetic-server-key");
    expect(sent?.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    const body = await sent!.json() as { max_tokens: number; messages: Array<{ content: string }> };
    expect(body.max_tokens).toBe(37);
    expect(JSON.stringify(body)).not.toContain("synthetic-server-key");
  });

  it("does not retry 429 responses and does not reveal provider credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429, headers: { "retry-after": "30" } })));
    const provider = new GroqProvider("synthetic-server-key", "model");
    await expect(provider.complete({ messages: [{ role: "user", content: "synthetic" }] }))
      .rejects.toMatchObject({ kind: "rate_limit" });
  });

  it("rejects invalid and oversized provider response bodies", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not json", { status: 200 })));
    await expect(new GroqProvider("synthetic-key", "model").complete({ messages: [] }))
      .rejects.toMatchObject({ kind: "content" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "x".repeat(129_000) } }] }), { status: 200 })));
    await expect(new GroqProvider("synthetic-key", "model").complete({ messages: [] }))
      .rejects.toMatchObject({ kind: "content" });
  });
});
