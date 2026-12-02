# AI Architecture

## Phase 4 status

The foundation defines provider-independent interfaces and a disabled provider. No cloud provider is contacted.

## Planned behavior

- Configurable primary and fallback providers and models.
- Eligible free-only providers such as Groq, Cloudflare Workers AI, OpenRouter, or local Ollama after verification.
- Server-only credentials and request processing.
- Quota monitoring, automatic failover within eligible free tiers, timeout, and circuit-breaker behavior.
- Optional streaming and Zod validation of structured output.
- User-isolated caching and no paid-model fallback.
- Source-grounded generation, prompt-injection safeguards, and educational safety boundaries.
- Previously generated content remains available if AI providers become unavailable.
