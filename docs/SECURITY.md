# Security

## Implemented controls

- `.env` and `.env.local` are ignored while `.env.example` contains placeholders only.
- Zod environment parsing is available.
- Supabase browser/server utilities keep privileged operations separate in principle.
- AI providers are disabled by default.

## Phase 5 controls

- Supabase credentials stay in environment variables.
- Browser and server clients use the publishable anon key, never a service-role key.
- Dashboard and profile mutations recheck the server-side authenticated user.
- Profile updates derive the row owner from `auth.uid()` and cannot replace `id`.
- Passwords are validated before Supabase calls.

## Required controls for later phases

- Enable RLS and owner predicates on every private table.
- Keep service-role keys out of browser code.
- Store uploaded documents in private Storage buckets.
- Treat uploads and AI output as untrusted data.
- Validate file type and size and scan or isolate processing where possible.
- Add prompt-injection instructions and source-grounding checks.
- Never present AI-generated explanations or answers as verified examination material.

## Phase 7 database-security controls

- CrimPrep-AI-Testing records the corrected Phase 7 generation migration as `20261202161137 phase7_ai_generation_corrected`; the local migration filename still requires version reconciliation.
- Authenticated clients have `SELECT` only on owner-readable generation status, questions, usage, provider usage, and cache tables.
- Clients receive no insert/update/delete grants on jobs, questions, answer keys, usage, provider usage, or cache.
- System mutations execute only through `SECURITY DEFINER` RPCs that require the Supabase `service_role` context and an explicit non-null owner UUID.
- `generated_question_answers` has no authenticated `SELECT` grant and no direct mutation grant.
- Question payloads cannot contain `correctAnswer`, `answerPayload`, or `answer_payload` keys.
- Cache payloads reject answer-key fields and are invalidated after material/content changes.
- Student-readable question payloads use strict allowlists and contain no explanations, accepted alternatives, correct answers, or essay grading criteria.
- Personal text materials create owner-owned text chunks and are invalidated/reindexed after edits.
- Provider mutation RPCs require service-role context and explicit owner/job IDs.
- Generation relation triggers verify job owner, review-session owner, and allowed source chunks.

## Phase 7 quota controls

- Quota reservations and settlements use PostgreSQL transactions and application/per-user advisory locks.
- Reserved, settled, and failed records remain counted for the configured hourly window; abandoned reservations expire and are excluded from active capacity.
- The trusted server uses the database configuration table rather than client input.
- A single reservation attempt is settled at most once, and fallback/provider attempts are recorded by provider/model and usage unit.
- Application quotas are operational safeguards, not guarantees of provider free-tier compliance.

## Phase 8 assessment controls

- Assessment mutations use owner-authenticated Server Actions and service-role-only, row-locked RPCs; authenticated users have no direct mutation grants.
- Per-attempt public question snapshots are separated from protected answer-key snapshots. Authenticated users cannot read either the original answer table or assessment answer-key snapshot table.
- Learning feedback is available only after the learner saves that question's response. Exam score rows and summaries are gated until submission or server-verified expiry.
- Exam deadlines are generated and checked using PostgreSQL timestamps. Client timers cannot alter the stored deadline; late saves are rejected and submission is serialized/idempotent.
- Objective scoring runs server-side. Multiple-response scoring uses exact-set equality, and unanswered items are counted separately.
- Essay results remain pending until an evaluator writes a completed result. The deterministic evaluator is test-only and explicitly disclaims factual accuracy; live provider evaluation remains disabled until verified and wired through existing quota safeguards.
- Migration `202612030003_phase8_assessment_engine.sql` is local only. Do not execute it remotely or use automated `db push` before review and deployment preparation.

## Phase 7 controls

- Provider credentials are server-only and the default is `AI_ENABLED=false`.
- Free-only mode is the default; unlisted models and unverified providers are rejected or disabled.
- Generation is authenticated, owner-validated, bounded, de-duplicated, and isolated by source/configuration fingerprints.
- Protected answer rows have no authenticated `SELECT` grant.
- PDF and personal-note content is treated as untrusted prompt data and is excluded from raw logs.
- Live provider calls require manual credentials and privacy/terms verification.
