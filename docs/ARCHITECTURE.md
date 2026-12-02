# Architecture

CrimPrep AI uses a modular Next.js full-stack monolith with App Router, server actions or route handlers in future phases, Supabase PostgreSQL/Auth/Storage, and server-only AI orchestration.

## Layers

- `src/app`: routes, layouts, and API surfaces.
- `src/components`: shared layout, dashboard, review, and UI components.
- `src/features`: future vertical modules.
- `src/lib/supabase`: browser, server, and session utilities.
- `src/lib/ai`: provider-independent interfaces and configuration.
- `src/lib/validation`: Zod schemas.
- `src/lib/analytics`: deterministic analytics helpers.
- `supabase/migrations`: future schema migrations.

## Phase 5 authentication

Authentication uses cookie-based Supabase SSR utilities, Next.js Server Actions, `auth.getUser()` identity checks, Next 16 Proxy for optimistic route redirects, and RLS-backed profile reads and updates. The dashboard is server-protected independently of Proxy.

## Phase 6 review workspace

`/subjects`, `/library`, and `/review` use server-verified identity and owner-filtered Supabase queries. Server Actions validate Zod schemas and recheck ownership before inserts and updates. PDF uploads are private and size/type constrained; extraction remains subject to live PDF evidence.

Phase 7 adds a server-only generation action and `/review/[id]` confirmation route. Provider calls never originate in client code. Generation persists jobs and questions, while protected answer payloads have no authenticated `SELECT` grant.

Phase 7 closure is conditional on isolated database integration: live results reported by the project owner are recorded separately from local checks. The local workspace did not connect to Supabase during the 3 Dec 2026 closure pass because the configured endpoint could not be verified as the named test project and the server-only service key was absent. `AI_ENABLED` remains false.

Test-only generation injection is restricted to non-production Playwright runs, the fixed CrimPrep-AI-Testing project ref, explicit server environment flags, and a server-only service key. It is not enabled by client form data and is never used as a provider fallback.

## Future essay assessment

Essay evaluation remains unimplemented. The planned AI-assisted rubric is conceptual accuracy 40%, completeness 30%, critical reasoning 20%, and clarity/organization 10%. Feedback must be formative, source-grounded, and explicitly labeled AI-assisted.

## Deployment

The foundation is compatible with Vercel-style serverless deployment. Privileged credentials stay server-side and live integrations remain disabled unless configured.
