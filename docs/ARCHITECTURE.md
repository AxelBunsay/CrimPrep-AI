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
- `supabase/migrations`: versioned schema migrations; reconcile local filenames with remote ledger versions before deployment.

## Phase 5 authentication

Authentication uses cookie-based Supabase SSR utilities, Next.js Server Actions, `auth.getUser()` identity checks, Next 16 Proxy for optimistic route redirects, and RLS-backed profile reads and updates. The dashboard is server-protected independently of Proxy.

## Phase 6 review workspace

`/subjects`, `/library`, and `/review` use server-verified identity and owner-filtered Supabase queries. Server Actions validate Zod schemas and recheck ownership before inserts and updates. PDF uploads are private and size/type constrained; extraction remains subject to live PDF evidence.

Phase 7 adds a server-only generation action and `/review/[id]` confirmation route. Provider calls never originate in client code. Generation persists jobs and questions, while protected answer payloads have no authenticated `SELECT` grant.

Phase 7/7.5 closure verification on 3 Dec 2026 passed the concurrent quota runner, 10 sequential Playwright cases with two scenario-specific skips, separately run mock failure/timeout cases, 88 unit tests, lint, typecheck, production build, and `npm audit`. External AI remained disabled.

Test-only generation injection is restricted to non-production Playwright runs, the fixed CrimPrep-AI-Testing project ref, explicit server environment flags, and a server-only service key. It is not enabled by client form data and is never used as a provider fallback.

## Phase 7.5 PRC TOS

The PRC TOS blueprint is versioned reference data. Authenticated users can read published blueprint weights and source verification states, but cannot mutate official records. Owner-scoped material mappings connect private study materials to official subject areas and, only when source-verified competency rows exist, competencies. Review sessions pin a blueprint version and store deterministic per-area objective/essay allocations. A database trigger assigns generated-question subject metadata from those slots and validates every source chunk against that owner’s mapping. Protected answers, existing quota RPCs, and Custom Review behavior remain unchanged.

Only the six subject weights listed by the PRC advisory dated 30 July 2025 are verified and seeded. Detailed PRC competency verification is a pending enhancement until official documents are verified. CrimPrep-AI-Testing records the corrected TOS migration as `20261202194624 phase75_prc_tos_corrected`; preserve local migration filenames and defer migration-history reconciliation, including the combined permission migration, until deployment preparation. Automated `db push` is prohibited until reconciliation is complete and approved.

## Phase 8 Interactive Assessment Engine

Learning and Exam attempts are built from owner-authorized ready review questions. Attempt question and protected answer snapshots decouple the assessment lifecycle from later review cleanup. Student responses, scores, essay-evaluation states, server deadlines, summaries, subject summaries, and mistake-review events are separate owner-linked records.

Authenticated clients can read only their own attempt data. All attempt creation, response writes, scoring, submission, timer expiry, essay-result storage, and mistake-history writes use service-role-only RPCs called after server-side authentication and ownership checks. Learning objective feedback is released only after answering that item; Exam scores and explanations are released only after terminal submission. Database timestamps govern deadlines, and row locks make submit/expiry transitions idempotent under concurrency.

Objective scoring is deterministic: text uses NFKC normalization, case folding, trimming, and whitespace collapse; identification accepts exact normalized alternatives; multiple-response uses exact-set equality; unanswered items are counted separately. Essay results support pending/completed states and rubric JSON. The deterministic evaluator is test-only and explicitly does not assess factual accuracy; live provider evaluation remains disabled until verified and wired through the existing quota controls.

The Phase 8 schema is in `supabase/migrations/202612030003_phase8_assessment_engine.sql` with rollback-only assertions in `tests/integration/phase8-postgres.sql`. It maps to Testing remote version `20261203044002` (reported independently by the user). Phase 8's six authenticated Playwright cases passed with owner-owned synthetic fixtures, including in the current QA run. Do not reapply it or use automated `db push`.

## Phase 9 Adaptive Learning Foundation

Phase 9 reuses Phase 8 objective attempts and scores. It adds owner-isolated learning events, mastery snapshots, difficulty preferences, spaced-repetition schedules, Smart Review recommendations, study plans, and daily plan rows. All mutations remain server-authorized and ordinary authenticated roles receive owner-scoped reads; essay scores and pending/mock evaluations are not included in mastery.

Mastery is deterministic and explainable, requires five objective attempts, combines overall and recent accuracy with evidence volume and review history, and reports insufficient evidence rather than invented low mastery. Spaced repetition uses 1/3/7/14/30-day defaults. PRC weights and competency data are never inferred or modified. The local migrations map to Testing versions `20261203101720` (original) and `20261203114423` (incremental), as reported independently by the user.

The original SQL file is `supabase/migrations/202612040001_phase9_adaptive_learning.sql`; incremental work is in `supabase/migrations/202612040002_phase9_incremental_completion.sql`. The repository rollback-only assertions are in `tests/integration/phase9_incremental-postgres.sql`. User-reported Phase 9 verification includes 29 independent behavioral checks, 18 repository SQL checks, 42/42 RLS-enabled public tables, and four concurrent stress cases. The final Phase 7–9 E2E suite passed in this Phase 10 QA run.

## Phase 10 security and quality

The Testing project reports local `202612040003_phase10_storage_limits.sql` as remote `20261203153735`, and local `202612040004_phase10_rls_auto_enable_grants.sql` as remote `20261203153738`. Reported remote state is private PDF-only Storage with a 20 MiB limit, revoked direct execution grants on the RLS auto-enable event-trigger function, preserved trigger behavior, and protected answer/quota tables. These remote facts are supplied verification; no database query or SQL re-execution was performed in this QA run.

Application PDF processing validates content, not only the MIME header. Untrusted study material is screened for common prompt-injection patterns before Custom Review and PRC TOS generation. These heuristic controls are defense-in-depth; AI remains disabled until provider terms, privacy, quota, and performance are separately approved.

The deterministic essay evaluator is test-only and explicitly does not assess factual accuracy. Live provider-backed essay evaluation remains future work; any rubric must be formative and source-grounded.

## Migration-history reconciliation

The local/remote mapping is not guaranteed by matching filenames or version strings. Before a fresh database installation or production promotion, compare the read-only migration ledger, normalized schema/RPC definitions, grants, RLS/Storage policies, and triggers; test the ordered local migration chain on a disposable database; and compare the resulting schema. Do not replay already-applied migrations or use automated `db push`. Production deployment requires a separately approved backup/PITR plan and rollout/rollback procedure.

## Deployment

The foundation is compatible with Vercel-style serverless deployment. Privileged credentials stay server-side and live integrations remain disabled unless configured.
