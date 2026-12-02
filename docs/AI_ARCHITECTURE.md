# AI Architecture

## Phase 4 status

The foundation defines provider-independent interfaces and a disabled provider. No cloud provider is contacted.

## Phase 7 status

Implemented as a disabled-by-default server-only foundation:

- Groq OpenAI-compatible adapter with bounded timeout, retries, circuit breaker state, and model allowlist.
- Cloudflare, OpenRouter, and Ollama remain independently disabled until credentials, terms, model IDs, privacy, and data handling are verified.
- Zod schemas validate objective and essay question structure and reject duplicate question IDs.
- Source chunks are owner-filtered, page-range filtered, de-duplicated, bounded, and checked against selected source references.
- Generation jobs, question payloads, protected answer payloads, usage logs, provider usage, and cache records have owner-isolated RLS.
- Free-only mode defaults to enabled and rejects unlisted Groq model IDs.
- Live provider calls consume no quota during routine automated tests.
- Generation mutation RPCs require the trusted server/service-role context; authenticated clients only receive owner-read access.
- Quota reservations count active reserved, settled, and failed requests by configurable application/user hourly limits.
- Source coverage validates subject/material/chapter/topic relationships and ready-status/ready-processing state.
- Text materials are indexed without PDF page references.
- Provider requests use a shared abort controller and deadline; retries/fallback attempts receive separate attempt IDs.

## Planned behavior

- Configurable primary and fallback providers and models.
- Eligible free-only providers such as Groq, Cloudflare Workers AI, OpenRouter, or local Ollama after verification.
- Server-only credentials and request processing.
- Quota monitoring, automatic failover within eligible free tiers, timeout, and circuit-breaker behavior.
- Optional streaming and Zod validation of structured output.
- User-isolated caching and no paid-model fallback.
- Source-grounded generation, prompt-injection safeguards, and educational safety boundaries.
- Previously generated content remains available if AI providers become unavailable.
