# AI Provider Setup

## Current status (11 December 2026)

External providers are disabled. `AI_ENABLED=false` and `AI_EXTERNAL_REQUESTS_ENABLED=false`; the application's verified no-cost Groq model allowlist is empty. Do not set either flag to true, add a model, create a provider account, or send provider requests without separate product, privacy/legal, academic, and cost approval.

Only the Groq adapter currently sends a real API request. Cloudflare, OpenRouter, and Ollama are disabled placeholders. The deterministic provider in tests is a mock and does not establish live provider compatibility.

The Groq catalog reviewed for Phase 13.5 lists GPT-OSS 20B at $0.17 input/$0.36 output per million tokens and GPT-OSS 120B at $0.33/$0.71; Qwen 3.8 27B is $0.80/$4.00. These are paid. No model is allowlisted. The current catalog and terms can change; verify before any future configuration. [Groq model catalog](https://console.groq.com/docs/models)

## Environment configuration

Set only server-side values in the relevant ignored local file or approved server secret vault. `.env.example` contains blank/safe placeholders.

```text
AI_ENABLED=false
AI_EXTERNAL_REQUESTS_ENABLED=false
AI_FREE_ONLY=true
AI_PRIMARY_PROVIDER=
AI_PRIMARY_MODEL=
AI_FALLBACK_PROVIDERS=
AI_REQUEST_TIMEOUT_MS=30000
AI_MAX_OUTPUT_TOKENS=6000
AI_APP_QUOTA_PER_HOUR=20
AI_USER_QUOTA_PER_HOUR=5
GROQ_API_KEY=
```

The live gate requires both AI flags, the no-cost-only setting, a reviewed allowlisted model, server-side key, and request-level consent. The current allowlist is intentionally empty. Hourly limits count API requests, not dollars or tokens; they are not a financial budget. Hard token-cost accounting and a spend cap are outstanding prerequisites for any future activation.

The form consent covers sending selected source text, source references and optional selected notes. Groq's current policy says inference data is not retained by default but may be temporarily retained for reliability/abuse review up to 30 days; retained customer data is located in the US. Obtain privacy/legal approval before enabling any transfer. [Groq data handling](https://console.groq.com/docs/your-data)

## Provider behavior and limitations

- API keys are server-only; never use a `NEXT_PUBLIC_` prefix, include credentials in prompts, print keys, or commit secrets.
- The Groq adapter uses the OpenAI-compatible Chat Completions endpoint with JSON object output, a configured maximum output-token value, an overall timeout, a 128 KiB streamed response cap, one bounded transient retry, and circuit behavior for failures/rate limits.
- Application Zod validation remains required after provider JSON mode. Groq strict-schema outputs are available only on selected models and require stricter JSON Schema shapes; review compatibility before changing the current request. [Structured outputs](https://console.groq.com/docs/structured-outputs)
- Current application quotas default to 20 requests/hour for the app and five/user/hour, but the effective protected database quota must be separately verified. Groq also enforces organization-level request/token limits. [Rate limits](https://console.groq.com/docs/rate-limits)
- Prompt-injection screening and system instructions are defense-in-depth, not a universal live-model guarantee. Do not send private learner content for testing.
- Generated drafts cannot become academically approved or published examination questions automatically. Reviewer and publication controls remain mandatory.

## Future enablement checklist

1. Obtain separate product, academic, privacy/legal, and cost approval for a specific model and use case.
2. Review current official pricing, model access, provider terms, data location/retention, rate limits, response schema mode, and any subprocessor implications.
3. Implement hard token/dollar usage reconciliation and a fail-closed monthly spend ceiling before opening any billing path.
4. Create separate synthetic-test credentials, store them in a secret vault, and run mock/synthetic security tests first. Use a real provider only after explicit authorization; never transfer instance-A or other private learner data.
5. Verify user consent, ownership checks, prompt-size limits, source citations, invalid-output behavior, privacy redaction, concurrency, timeout, quotas and error handling.
6. Retain human academic review and a separate approval/publish transition. A model response is not academic verification.

See [AI Provider Configuration](./AI_PROVIDER_CONFIGURATION.md), [Phase 13.5 readiness](./PHASE13_5_AI_DEPLOYMENT_READINESS.md) and [production runbook](./PRODUCTION_DEPLOYMENT_RUNBOOK.md).
