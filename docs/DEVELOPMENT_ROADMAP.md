# Development Roadmap

## Phase 4: Foundation (current)

Implemented: framework setup, strict TypeScript, Tailwind, shadcn, environment utilities, Supabase client utilities, AI interfaces, tests, and documentation.

## Phase 5: Authentication and multi-user foundation (current implementation)

Implemented: registration, login, logout, password recovery, profile migration/RLS, authenticated dashboard shell, and server-verified profile updates. Database connections and live auth flows remain unverified until Supabase configuration is supplied.

## Phase 6: Review Workspace and Review Studio

Phase 6 task verification (2 Dec 2026):

1. Review workspace database foundation: `VERIFIED COMPLETE` - profiles and review workspace migrations were manually applied, eight public tables have RLS, and subject creation was demonstrated in Supabase.
2. Subject and material editing: `SOURCE COMPLETE / LIVE TEST PENDING` - owner-verified subject editing and material editing actions and controls are implemented; interactive editing remains pending authorized browser testing.
3. Review draft editing, resuming, and deletion: `SOURCE COMPLETE / LIVE TEST PENDING` - draft title/notes editing and deletion controls are implemented and owner-filtered; end-to-end browser verification remains pending.
4. PDF extraction and private upload processing: `PARTIAL` - PDF type/size validation, private Storage upload, server download, `unpdf` text extraction, chunk storage, and processing statuses are implemented. Scanned-image PDFs, outline destinations/page numbers, and live PDF upload behavior remain unresolved until authorized test PDFs are available.
5. Dashboard subject counts: `SOURCE COMPLETE / LIVE TEST PENDING` - the dashboard now queries the authenticated user's exact subject count; browser/database verification remains pending.
6. Cross-user isolation and migration integrity: `PARTIAL` - owner-filtered RLS/policies and ownership checks are present in source and manual database verification covers RLS; cross-account behavior and the already-modified migration worktree require interactive/live review before commit.

AI generation remains disabled and is not part of Phase 6 completion.

## Phase 7: AI Intelligence Engine

Implemented foundation: server-only provider interfaces, strict free-only defaults, Groq adapter, bounded fallback/circuit behavior, Zod output validation, source-grounded context assembly, generation jobs, protected answer storage, owner-isolated cache/usage tables, and Review Studio generation controls.

Closure update (3 Dec 2026): the concurrent quota runner passed its per-user, global, duplicate-request, provider-attempt, settlement, and expiry scenarios against CrimPrep-AI-Testing. The complete Phase 7/7.5 Playwright suite passed 10 tests with two scenario-specific skips; the mock failure and timeout scenarios passed in separate runs. All 88 unit tests, lint, typecheck, production build, and `npm audit` passed. AI remains disabled and no external provider calls were made.

Remaining production gates: verify current provider models, free-tier eligibility, privacy terms, and quotas before any live AI use. Live AI remains disabled.

## Phase 7.5: PRC Table of Specifications Integration

Subject-level integration is verified against CrimPrep-AI-Testing. The versioned PRC_LEC v1 blueprint contains the six official subject areas and weights verified on the PRC advisory dated 30 July 2025. Weighted allocation, owner-scoped material mappings, safe TOS mock generation, and the preliminary coverage dashboard passed integration checks. The corrected remote migration is recorded as `20261202194624 phase75_prc_tos_corrected`; preserve all local migration filenames and defer history reconciliation, including the combined permission migration, until deployment preparation. Automated `db push` is prohibited until reconciliation is complete and approved.

Verification boundary: the advisory itself is verified. Its linked Resolution No. 07 s. 2025 PDF could not be text-extracted, and the user-cited Resolutions No. 02 s. 2024 and No. 06 s. 2025 were not independently verified. These references remain labeled linked/unverified or unverified. Detailed PRC competency verification is a pending enhancement until official documents are verified. No competency descriptions, subtopic weights, cognitive distributions, or official question counts are seeded.

The Testing schema and migration ledger were verified without replaying SQL. Phase 8 is scoped separately and its local migration remains unapplied pending review. Automated `db push` remains prohibited until migration-history reconciliation is complete and approved. No Phase 9 functionality is included.

## Phase 8: Interactive Assessment Engine

Implemented locally: normalized assessment modes, owner-linked attempts and question/key snapshots, responses, server deadlines, objective scores, essay-evaluation states, summaries, subject summaries, and mistake-review history. Learning Mode provides per-question feedback after an answer; Exam Mode withholds results until server-authoritative submission. Objective scoring uses deterministic normalization and exact-set matching for multiple responses.

Validation boundary: objective scoring and deterministic essay mock evaluation are covered by unit tests. Phase 8 Playwright and SQL integration tests require the reviewed migration and an owner-owned ready review fixture in the isolated Testing project. No migration was executed remotely. The test-only essay evaluator does not verify factual accuracy; real provider-backed essay evaluation remains pending provider review, quota integration, and explicit verification. Phase 9 is not started.

Learning Mode, Exam Mode, Smart Review, and essay scoring remain proposed for later phases.

## Phase 9: Adaptive Learning and Analytics

Foundation implementation is in progress on `development`. Phase 9 reuses submitted Phase 8 objective records and does not include essay scores or mock/provider essay evaluations in mastery estimates. The proposed schema adds owner-isolated learning events, mastery snapshots, spaced-repetition schedules, difficulty preferences, smart-review recommendations, and study plans.

Remote migration execution remains prohibited until local and database review are complete. No Phase 10 functionality is included.

## Future review modes

- Learning Mode: guided subject and topic learning with lower-pressure practice.
- Exam Mode: timed, structured simulation with deterministic scoring foundations.
- Smart Review: adaptive coverage and question selection after usage data and verified AI/provider behavior are available.

These modes are proposed only and are not implemented in Phase 6.

## Proposed later phases

- Authentication and profile management.
- Subjects, topics, materials, and private Storage.
- Questions, quizzes, mock examinations, and deterministic scoring.
- AI generation after verification and enablement.
- Flashcards, mistakes, spaced repetition, analytics, and study planning.
- Administration and deployment hardening.
