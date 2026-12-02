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

Closure status (3 Dec 2026): source and local automated validation are complete. This closure run passed 73 unit tests, 7 standard Playwright smoke tests, lint, typecheck, production build, and audit (zero vulnerabilities). The isolated Phase 7 Playwright suite skipped all 5 scenarios because credentials/project identity were unavailable. The project owner previously reported 33 PostgreSQL structural assertions and 24 PostgreSQL behavioral checks passed in CrimPrep-AI-Testing; those were not independently rerun here.

Remaining production gates: execute `tests/integration/concurrent-quota.mjs` and `npm run test:e2e:phase7` with the exact isolated-project environment and server-only test credentials; verify current provider models, free-tier eligibility, privacy terms, and quotas. Live AI remains disabled. PDF page chunks are linked to matching chapter ranges, and text chunks can be associated with a selected text chapter.

## Phase 7.5: PRC Table of Specifications Integration (proposed)

Proposed scope only; no implementation has started. Verify official PRC source documents and publication dates before importing specifications. Candidate work includes versioned official examination blueprints for six criminology subject areas, weighted coverage, competency/topic mapping, TOS-aligned question generation, weighted mock examinations, competency-level performance tracking, and integration with existing custom review coverage. Do not treat unofficial or unverified blueprints as authoritative.

Learning Mode, Exam Mode, Smart Review, and essay scoring remain proposed for later phases.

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
