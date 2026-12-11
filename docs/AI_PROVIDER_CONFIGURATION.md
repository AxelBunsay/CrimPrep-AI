# AI Provider Configuration and Data Boundary

**Reviewed:** 11 December 2026 (Asia/Manila)  
**Current application state:** external AI is disabled; there is no verified no-cost model allowlist.

## Current integration state

Only the Groq chat-completions adapter makes a real external request. Cloudflare, OpenRouter, and Ollama are configuration placeholders backed by disabled adapters. Do not treat their environment keys or model names as implemented providers. The deterministic test provider is restricted to the isolated test gate and is not evidence of live provider acceptance.

The Groq model catalog currently lists `openai/gpt-oss-20b` at $0.17/$0.36 per million input/output tokens and `openai/gpt-oss-120b` at $0.33/$0.71; the Qwen model is $0.80/$4.00. These are paid models, so none is in `VERIFIED_NO_COST_GROQ_MODELS`. The allowlist intentionally remains empty. No request, account lookup, subscription, or model call was made. Recheck model pricing, account entitlement, model permissions, and provider terms before any future approval. [Current model catalog](https://console.groq.com/docs/models)

The code requires both `AI_ENABLED=true` and `AI_EXTERNAL_REQUESTS_ENABLED=true`, `AI_FREE_ONLY=true`, one allowlisted Groq model and server-side key, plus per-request consent. Current policy prevents nonempty provider fallbacks. This second runtime switch is not a business/budget meter; it remains false in all current environments. App/user limits count provider requests (20/hour application, 5/hour user defaults) rather than tokens or dollars. There is no hard monthly spend meter, token-cost reconciliation, or verified billing cap. Therefore the empty allowlist and false flags are the cost boundary; request quotas alone must never be presented as cost protection.

## Provider request and safety behavior

- Calls are server-side only and use the Groq OpenAI-compatible Chat Completions API. API keys are only sent in the Authorization header and are not part of request messages.
- The request uses JSON-object mode, configured output-token ceiling (`AI_MAX_OUTPUT_TOKENS`, maximum 6,000), and the overall timeout (`AI_REQUEST_TIMEOUT_MS`, 1–120 seconds). A response body is streamed with a 128 KiB cap. HTTP 429 is not retried on the limited provider; a circuit opens. Other transient failures have one bounded retry inside the total deadline. Provider errors returned to users are generic.
- Generated content is parsed and validated by the application's Zod schemas, source IDs must belong to the selected source set, and all generated answers stay private to the owner. A generated practice item is not an academically approved or published examination question. The independent reviewer and publication gates remain required.
- Selected owned source text and selected, owner-authorized Smart Notes can be sent only after the request checkbox is checked and both server flags are enabled. Optional personal notes are limited to 1,500 code points in the external prompt. Source chunks and serialized prompt are bounded; unselected materials are not read into the provider prompt. Auth tokens, credentials, account profile fields, other learners' records, and pre-existing assessment answer keys are not prompt inputs.
- The UI warns that generated explanations can be inaccurate and should be checked against cited sources. The text-screening heuristic and system instruction are defense-in-depth; they cannot establish universal prompt-injection resistance for an untested live model. No external model has been evaluated with real/private data.
- Groq states that inference inputs/outputs are not retained by default, but reliability/abuse investigations can retain them up to 30 days unless ZDR is enabled; data retained by Groq is located in the United States. This transfer/retention profile requires privacy/legal review and user approval before activation. [Groq data handling](https://console.groq.com/docs/your-data)
- Groq limits apply at organization level and cover request and token rates; application quotas do not replace provider quotas. [Groq rate limits](https://console.groq.com/docs/rate-limits)
- The adapter uses JSON-object mode followed by local Zod validation, not provider strict-schema mode. Groq documents strict structured-output support for selected models only; evaluate model support and schema restrictions before changing the adapter. [Groq structured outputs](https://console.groq.com/docs/structured-outputs)

## Deterministic features and AI-dependent features

| Capability | Behavior / dependency |
|---|---|
| Learning Mode, Exam Mode, answer scoring, mistake recovery, mock-exam timer/rating/history | Deterministic application/database logic; no AI request is needed. |
| Adaptive weakness analysis, mastery calculations, review queue and weekly plan | Deterministic calculations from authorized learner evidence; no external provider is needed. |
| Flashcards and saved source material | Existing deterministic/private workflow. |
| Smart Notes OCR | Local browser Tesseract.js/WASM; no external AI provider is used. OCR text still needs user confirmation and academic review before use as a source. |
| Custom question/essay drafting and AI answer explanations | Requires an external provider in production; currently unavailable. Existing saved content and draft/save workflows remain usable. |
| Provider-independent fallback | Existing user-facing saved/deterministic learning paths remain; there is no currently verified second live provider. |

## Environment inventory

Values in `.env.example` are empty/safe examples, not credentials. Keep separate environment files and secret stores for local development, isolated tests, staging, and production. Never copy instance-A, b8e1, staging, or production keys between environments. Next.js only exposes variables prefixed `NEXT_PUBLIC_` to browser bundles; every other key below must remain server-only.

| Variable | Required/default | Sensitive / scope | Validation and guidance |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Required for hosted authenticated flows; empty sample | Public; build/runtime environment-specific | Use the exact local, test, staging, or production API. Validate HTTPS and approved host before deployment. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Preferred public key; empty sample | Public | Use only the publishable/anon class key, never a service-role key. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional legacy fallback | Public | Use only when publishable key is absent; do not set both casually. |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` sample | Public | Set exact HTTPS canonical origin and matching Auth redirect allowlist outside local development. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional in sample; only required for approved trusted server RPC flows | **Secret, server-only** | Store in the platform secret vault. Never log, prefix with `NEXT_PUBLIC_`, send to a browser, or use in client-side tests. |
| `AI_ENABLED` | `false` | Server-only control | Exact `true`/`false`; keep false. |
| `AI_EXTERNAL_REQUESTS_ENABLED` | `false` | Server-only kill switch | Exact `true`/`false`; independently keep false. |
| `AI_FREE_ONLY` | `true` | Server-only policy | Exact `true`/`false`; paid requests are rejected. |
| `AI_PRIMARY_PROVIDER`, `AI_PRIMARY_MODEL`, `AI_FALLBACK_PROVIDERS` | Empty / empty / empty | Server-only | No live model is approved; nonempty fallbacks are rejected. |
| `AI_REQUEST_TIMEOUT_MS` | `30000` | Server-only | Integer 1,000–120,000; configure only after platform duration testing. |
| `AI_MAX_OUTPUT_TOKENS` | `6000` | Server-only | Integer 1–6,000. This is an output bound, not a cost ceiling. |
| `AI_APP_QUOTA_PER_HOUR`, `AI_USER_QUOTA_PER_HOUR` | `20`, `5` | Server-only; database quota config is separately protected | Bounds 1–1,000 and 1–100. Verify the protected DB quota configuration independently before AI approval. |
| `GROQ_API_KEY` | Empty | **Secret, server-only** | Do not create or add until provider, privacy, budget, and academic use are approved. |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Empty | Account ID may identify tenant; token is secret/server-only | Adapter is disabled; no activation supported. |
| `OPENROUTER_API_KEY` | Empty | **Secret, server-only** | Adapter is disabled; no activation supported. |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, empty | Server-only | Adapter is disabled; localhost is not a production endpoint. Avoid an untrusted URL/SSRF path if support is implemented later. |
| `PLAYWRIGHT_TEST`, `AI_TEST_*`, `PHASE7_*`, `PHASE11_*` | Absent in normal deployment | Test-only; values can be sensitive | Never put in production or ordinary previews. Test mock gate is environment/project restricted. |

`src/lib/ai/provider.ts` validates AI booleans, enums, timeout, token ceiling, quotas, and fallback names. `src/lib/env.ts` defines the global schema, but is not imported as a centralized startup gate; deployment still needs a preflight that verifies required Supabase keys, exact HTTPS origin, runtime version, and secret scopes without printing values.

## Enablement procedure (future approval required)

1. Obtain explicit product, privacy/legal, academic, and cost authorization for one provider and one model; define a hard monthly cost ceiling and token-based reconciliation first.
2. Confirm current model price and account entitlement; terms, retention/data location, organization-level rate limits, strict JSON support, and permitted use; configure provider-side spend limits and data-retention controls.
3. Add the exact model to the no-cost allowlist only if the account's no-cost eligibility is verified and that condition remains true. Otherwise this `freeOnly` mode must remain off and this application must continue to block the request.
4. Configure a separate synthetic-only test environment. Verify request redaction, consent, timeout, 429 and malformed response behavior, usage accounting, content review, and academic publication controls without private learner data.
5. Rotate an environment-specific key using the provider console, store it in a server secret vault, verify it is not in client bundles/logs, then enable the two flags only in the approved test environment. Measure cost and latency before any limited live pilot.
6. Keep instance A, exam bank, and real learner records outside provider tests. An explicit new approval is required before live provider acceptance.
