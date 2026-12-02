# AI Provider Setup

Phase 7 providers are disabled by default. These instructions require manual approval and verification before `AI_ENABLED=true`.

## Phase 7 closure state

As of 3 Dec 2026, `AI_ENABLED=false` in the local environment. The local workspace has no `SUPABASE_SERVICE_ROLE_KEY`; provider credentials, if present in ignored local environment files, were not read or used during closure verification. The configured Supabase endpoint could not be confirmed as CrimPrep-AI-Testing without exposing or relying on unverified project identity, so no remote API or database requests were made. External providers remain unactivated.

## Groq primary adapter

The implementation uses Groq's official OpenAI-compatible endpoint:

`https://api.groq.com/openai/v1/chat/completions`

Groq documentation confirms the OpenAI-compatible chat-completions pattern and server-side API key use. The current model catalog, account eligibility, quotas, and free-only status were not live-verified in this workspace.

The free-only allowlist contains these candidate identifiers:

- `openai/gpt-oss-20b`
- `openai/gpt-oss-120b`
- `qwen/qwen3.8-27b`

These names are implementation candidates, not proof of current availability or free-tier eligibility. Before enabling one, verify it in the account's current Groq model catalog and documented pricing/rate-limit response. Do not add paid or deprecated identifiers to the allowlist.

Set only server-side placeholders in `.env.local`:

```text
AI_ENABLED=false
AI_FREE_ONLY=true
AI_PRIMARY_PROVIDER=groq
AI_PRIMARY_MODEL=<verified-free-model-id>
AI_FALLBACK_PROVIDERS=
AI_REQUEST_TIMEOUT_MS=30000
GROQ_API_KEY=<secret-created-in-Groq-console>
AI_APP_QUOTA_PER_HOUR=20
AI_USER_QUOTA_PER_HOUR=5
```

Before live enablement:

1. Create a Groq API key in the account console.
2. Confirm the selected model is available to the account and free-only under the current terms.
3. Confirm rate limits, Retry-After behavior, response-format support, retention, and data handling.
4. Set `AI_FREE_ONLY=true` and keep spend limits at zero or no-billing configuration where available.
5. Enable in a review deployment only after credentials are stored outside source control.
6. Run a small manual generation and inspect provider usage, privacy behavior, and no paid fallback.

## Cloudflare

The Cloudflare adapter is disabled until account ID/token permissions, exact model IDs, free-tier enforcement, and privacy terms are verified. The proposed Gemma and Qwen IDs must not be activated from assumptions.

## OpenRouter

The OpenRouter adapter is disabled. Verify each model's exact ID, free-label eligibility, privacy policy, model-provider training policy, and whether the model can return structured JSON before use.

## Ollama

Ollama is optional and is not reachable through Vercel localhost assumptions. Verify that a reachable private deployment exists and that network, authentication, and privacy boundaries are appropriate.

## Trusted server configuration

Set `SUPABASE_SERVICE_ROLE_KEY` only on a server deployment. Never expose it through `NEXT_PUBLIC_*`, browser code, logs, or client responses. Migration 004 rejects mutation RPC calls unless `auth.role()` is `service_role` and an explicit owner is supplied.

## Persistent quota and cache

Apply migration `202612020004_ai_generation.sql` manually only after database review and approval. The migration includes owner RLS, insert-only protected answers, generation status, usage logs, cache, and a transaction-level reservation function.

## Deferred modes

Learning Mode, Exam Mode, Smart Review, and complete essay scoring are Phase 8 or later. Generated answers must remain separate from future assessment presentation.
