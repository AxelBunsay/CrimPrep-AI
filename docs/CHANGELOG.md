# Changelog

## Phase 4 - Project Foundation

- Proposed and documented the CrimPrep AI system architecture and module set.
- Initialized Next.js App Router with strict TypeScript and Tailwind CSS.
- Configured shadcn/ui and Lucide React.
- Established Midnight Violet design tokens and the initial branded landing page.
- Added optional Supabase browser/server utilities and placeholder environment validation.
- Added provider-independent disabled-by-default AI interfaces.
- Added Vitest and Playwright configuration and initial smoke tests.
- Preserved existing README, .gitignore, .qodo, Git metadata, and the development branch.

## Phase 5 - Authentication Foundation

- Added server-validated registration, login, logout, recovery, and password update flows.
- Added Next 16 Proxy session refresh and optimistic auth route protection.
- Added protected dashboard and supported profile editing.
- Added owner-linked profiles migration with RLS and a secure auth-user trigger.
- Added auth validation, migration policy, and browser smoke tests.
- Left live database/auth behavior unverified until Supabase credentials are configured.

## Phase 6 - Review Workspace Foundation

- Added owner-isolated subjects, topics, materials, sections, chunks, review sessions, and review sources.
- Added private PDF/text material handling and owner-path Storage policies.
- Added `/subjects`, `/library`, and `/review` server-protected routes.
- Added draft review configuration, page-range validation, editing/resume/deletion controls, material editing, private PDF processing, and truthful AI-unavailable messaging.

## Phase 7 - AI Intelligence Engine Foundation

- Added server-only provider configuration and a Groq-compatible adapter.
- Added Zod-validated generated objective and essay schemas.
- Added bounded source retrieval, duplicate removal, exact source-reference checks, generation status, quota reservation, cache, and usage records.
- Added protected answer-key storage with no authenticated direct `SELECT` grant.
- Added Review Studio format cards, live configuration summary, Generate Review action, and confirmation route.
- Kept all providers disabled by default and added mocked-only automated coverage.

## Phase 7 - Integration Closure (3 Dec 2026)

- Corrected PL/pgSQL conditional closures in migration 004 and its integration assertion helper.
- The concurrent quota runner passed against CrimPrep-AI-Testing; the complete Phase 7/7.5 Playwright suite passed 10 cases with two scenario-specific skips, and mock failure/timeout cases passed separately.
- Local lint, typecheck, 88 unit tests, production build, `npm audit`, and diff checks passed; live provider use remains disabled.
- Added a server-side test-only mock injection gate bound to the exact test project ref, isolated concurrent quota runner, and separately gated authenticated Review Studio Playwright suite.
- Fixed omitted quiz/essay count form values and linked extracted PDF/text chunks to selected chapter ranges for source coverage tests.

## Phase 7.5 - PRC TOS Integration (3 Dec 2026)

- Verified the six official subject weights from the PRC advisory dated 30 July 2025; stored linked and user-cited but unverified references with explicit statuses.
- Added versioned blueprint/subject/source/competency schema, owner-RLS study-material mappings, version-pinned session allocations, and trusted question subject assignment.
- Added deterministic weighted allocation, TOS Review mode, source-coverage feedback, material mapping controls, and a preliminary coverage dashboard.
- Validated subject-level TOS integration against CrimPrep-AI-Testing; the corrected migration is recorded remotely as `20261202194624 phase75_prc_tos_corrected`.
- Kept detailed PRC competency integration pending official document verification. No mastery or passing prediction is implemented.
- Documented local-to-Testing migration versions while preserving filenames; migration-history reconciliation is deferred to deployment preparation, with automated `db push` prohibited until approval. No SQL was replayed and no production project was changed.

## Phase 8 - Interactive Assessment Engine (3 Dec 2026)

- Added normalized Learning/Exam attempts, immutable question and protected answer snapshots, responses, server deadlines, objective scores, essay-evaluation states, summaries, subject breakdowns, and mistake history.
- Added authenticated Learning Mode feedback, resumable attempts, timer-driven and manual Exam submission, post-submit results, and deterministic objective scoring with exact-set multiple-response matching.
- Added provider-independent essay evaluation storage and a deterministic test-only mock; live provider evaluation remains disabled and factual accuracy is not claimed by the mock.
- Prepared `supabase/migrations/202612030003_phase8_assessment_engine.sql` and rollback-only `tests/integration/phase8-postgres.sql` for review only. No remote migration was run.

## Phase 5 - Dashboard UI Refinement

- Added a reusable authenticated application shell with desktop sidebar and mobile navigation.
- Redesigned the dashboard with an asymmetrical Midnight Violet Bento Grid.
- Added truthful empty states for metrics, subject performance, study activity, and upcoming review.
- Moved profile editing to a protected `/settings` route.
- Improved auth shell and loading/error presentation.
- Added responsive landing/auth route viewport coverage.

## Phase 4 - Final Corrections

- Added explicit ignores for Playwright-generated reports and caches.
- Removed unused Next.js starter SVG assets.
- Removed the unused Geist font and retained Plus Jakarta Sans as the application font.
- Moved the shadcn CLI from runtime dependencies to development dependencies while preserving components.json and generated components.
- Added `.gitkeep` markers to intentionally empty architecture directories.
- Documented that Motion and Recharts are installed but not yet utilized.
