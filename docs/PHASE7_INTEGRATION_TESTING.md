# Phase 7 Isolated Integration Testing

## Safety Gate

Use only a separate Supabase test project. Do not use production credentials or the production database. Keep `AI_ENABLED=false` and do not create a Groq, Cloudflare, OpenRouter, or Ollama live configuration. Do not run migration 004 against a live project.

## Preflight

1. Create an isolated Supabase test project.
2. Apply migrations 001, 002, 003, and 004 only through the Supabase SQL editor or approved test migration runner.
3. Confirm migration 004 is not applied to the production project.
4. Create two test users, `owner-a@example.test` and `owner-b@example.test`.
5. Set `.env.local` to test-project values only.
6. Leave `AI_ENABLED=false` and `SUPABASE_SERVICE_ROLE_KEY` absent unless a test server process is explicitly used.

## Migration 003 Verification

Run:

```sql
select u.id,
       coalesce(p.full_name, '') as full_name,
       p.avatar_url
from auth.users u
left join public.profiles p on p.id = u.id;
```

Expected: every test user has a profile and non-empty `full_name`. Existing profile names and avatars must remain unchanged. Re-run migration 003 and confirm no duplicate profile rows appear.

## Migration 004 Static Verification

In SQL Editor, run `tests/integration/phase7-postgres.sql` only after migrations are applied.

Expected: every assertion returns `passed = true`, including:

- migration 004 tables exist;
- RPC signatures exist;
- authenticated answer-table privileges do not exist;
- active duplicate-job index exists;
- relation and cache triggers exist;
- one quota configuration row exists.

## Permission Matrix Verification

As each authenticated test user:

```sql
select * from public.ai_generation_jobs;
select * from public.generated_questions;
select * from public.generated_question_answers;
select * from public.ai_usage_logs;
select * from public.ai_cache;
```

Expected:

- jobs, questions, usage, and cache return only the current owner's rows;
- answer table select returns no privilege because direct access is revoked;
- direct insert/update/delete against questions, answers, jobs, usage, and cache is denied.

Test RPC denial from the `authenticated` role:

```sql
select public.reserve_ai_quota(auth.uid(), gen_random_uuid());
select public.create_ai_generation_job(auth.uid(), gen_random_uuid(), 'quiz', 1, 0, 'easy', 'english', 'a', 'b', '{}'::uuid[], 'k');
```

Expected: trusted-server-role error or denial. The test must not use the service-role key in browser code or SQL editor client sessions.

## Cross-User Isolation

Create a subject, PDF/text material, chapter, topic, and review session as Owner A. Sign in as Owner B and verify:

- Owner B cannot see Owner A's subjects, materials, chapters, topics, jobs, questions, usage, or cache.
- Direct cross-owner job and question RPC/service attempts are rejected.
- Storage object `/owner-a-id/...` is unreadable and undeletable by Owner B.
- Owner B cannot use Owner A's chunk IDs or PDF page references.

## PDF, Text, and Combined Sources

Owner A should create:

1. A text-only material with at least 40 characters; verify a `material_chunks` row has null PDF pages.
2. A processed PDF-only material; verify ready status and PDF page chunks.
3. A combined selection containing the text and PDF materials assigned to the same authenticated owner.

Expected:

- PDF-only selection cites PDF chunks and PDF pages.
- Text-only selection cites text chunks and no PDF pages.
- Combined selection cites both owners' actual ready chunks only.
- A queued/processing/failed PDF is rejected.
- An unrelated material or chapter cannot be added to the selected coverage.
- Invalid start/end ranges are rejected.

## Mock Provider Lifecycle

Use `tests/integration/mock-provider.ts` only with `NODE_ENV=test` or `PLAYWRIGHT_TEST=true`. It must fail closed otherwise.

A deterministic mock run should:

1. Save a review session and source rows.
2. Create a queued generation job.
3. Reserve quota for that job.
4. Record one provider attempt.
5. Finalize objective and essay counts transactionally.
6. Store objective and essay answer payloads separately.
7. Mark the job ready.
8. Store a cache row containing only question counts or public metadata, never answers.

Successful expected state:

- exactly the configured number of public questions;
- exact source chunk references;
- no correct answer/explanation/criteria in `question_payload`;
- answer rows exist only under the service-role finalizer;
- cache payload contains no protected fields;
- job status is `ready`.

Failure expected state:

- provider/mock failure transitions job to `failed`;
- no ready status;
- no incomplete question set;
- reservation is settled as `failed`;
- session remains available as a failed draft/job result.

## Concurrent Quota Test

Set `app_limit = 3`, `user_limit = 2`, `window_minutes = 60`, and `reservation_timeout_minutes = 10` in an isolated test instance.

Run reservations concurrently for separate owner/job pairs using the service-role context.

Expected:

- only two reservations for one owner;
- only three reservations application-wide;
- additional reservations return `allowed=false`;
- settled requests remain counted;
- failed requests remain counted;
- rejected/abandoned reservations do not consume active capacity;
- an already dispatched reservation may settle as failed without being erased by expiry cleanup.

## Independent Provider Attempts

For one generation job, call `record_ai_provider_attempt` for two synthetic provider UUIDs or provider/model attempts.

Expected:

- two unique `ai_provider_usage` rows;
- one job reservation row in `ai_usage_logs`;
- fallback/retry attempts are counted independently;
- duplicate attempt UUID updates or rejects instead of creating duplicate accounting;
- dispatch marker prevents expiry cleanup from discarding dispatched accounting.

## Rollback Procedure

Before testing:

- snapshot test project configuration;
- record current migration list;
- save test users and test objects outside the project if needed.

To stop or undo test data:

1. Delete test users only through the isolated test project's Auth UI; cascade deletes owner-linked rows.
2. Delete synthetic Storage objects by owner folder.
3. Drop test-only AI tables only if the test project is disposable and approved for teardown.
4. Restore quota configuration to 20/5 if manually changed.
5. Do not run migration 001 or 002 again.

To fully discard the test environment, delete the isolated Supabase test project. Do not alter production or execute remote rollback SQL against production.

## Actual Execution Evidence

No live integration execution is available in this workspace: `psql`, Docker, Podman, and PostgreSQL are unavailable. The SQL script is executable only after migration application in an isolated test project.
