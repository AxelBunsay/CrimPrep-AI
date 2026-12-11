# Production Deployment Runbook

**Status:** preparation only; no cloud project, production environment, migration, or deployment has been created or accessed.  
**Reviewed:** 11 December 2026 (Asia/Manila).

## Go/no-go gates

Do not deploy until all Phase 11 release gates, authenticated owner/cross-account acceptance, a patched Next.js 16.5.x release and complete regression suite, supported lint tooling, real academic question review, mock preset content readiness, privacy/legal and cost approval for any AI, independent recovery evidence, production secrets, monitoring, and named operational ownership are complete. At this checkpoint, production is **NO-GO**.

## Architecture and runtime requirements

The app uses Next.js App Router server actions/components, request-time Supabase Auth cookies, private Supabase Storage, and browser-side Tesseract.js/WASM for local OCR. Static export does not supply the required server action, auth-cookie, dynamic request, and private data behavior. Use a Node.js server or a verified compatible adapter. Next.js documents full feature support for the Node.js server and limited support for static export; platform adapter support varies. [Next.js deployment options](https://nextjs.org/docs/app/getting-started/deploying)

The project scripts are `npm run build` and `npm run start`. Install from `package-lock.json` using `npm ci`, run the complete test/security gates, then promote one immutable build artifact. The verified local runtime is Node `26.15.0` / npm `11.21.3`. The deployment image/platform must run a currently patched Node LTS line supported by this project's engine range and the selected Next.js release. The next official Next.js patch is scheduled for 15 December 2026; no production sign-off before applying it and retesting. Do not deploy a static export.

Single-instance `next start` is the simplest supported shape. A serverless or multi-instance deployment additionally needs platform-approved function duration, memory/temporary-storage limits, request body constraints, and server-action behavior. Browser OCR can consume significant client memory for large images/PDF page images; enforce and test limits on intended devices. No serverless OCR or AI workload latency/cost has been measured in this phase. If multiple app instances are used, configure a shared Next.js cache/tag coordination and consistent server-action encryption key if applicable to the selected deployment. Do not add infrastructure until a platform is selected and requirements are measured.

## Environment separation and secrets

Maintain separate local development, isolated synthetic testing, staging, and production configurations. Each uses a separate Supabase project, Auth redirect allowlist, Storage bucket, database secret, and logging/monitoring scope. Build and promote with public Supabase values appropriate to the destination; never let a preview/build target production data. Required/sensitive/server-only variables and exact validation rules are inventoried in [AI Provider Configuration](./AI_PROVIDER_CONFIGURATION.md).

Production setup:

1. Create approved Supabase production and staging projects under the organization's administrative controls. Set exact HTTPS `NEXT_PUBLIC_SITE_URL`, project `NEXT_PUBLIC_SUPABASE_URL`, and publishable key. Configure only exact Auth callback/password recovery origins.
2. Place `SUPABASE_SERVICE_ROLE_KEY` only in server runtime secrets if its trusted RPC operations are required. Restrict who can read/rotate it; keep it out of client bundles, logs, build artifacts, and ordinary preview environments. Rotate keys using the supported provider workflow and document the revocation/reissue date without storing the key here.
3. Set `AI_ENABLED=false`, `AI_EXTERNAL_REQUESTS_ENABLED=false`, provider keys empty, primary provider/model unset, fallbacks empty, and `AI_FREE_ONLY=true`. Do not enable external AI in a deployment using real learners before separately approved provider/legal/budget work.
4. Keep all test-only variables unset. Validate secret *presence, names, host class, and boolean/range validity* with a redacted preflight; never print values.
5. Confirm local-only OCR cache assets are treated as generated data and are not committed; browser WASM assets are served through the build with appropriate content/security policy.

## Supabase schema, Auth, Storage and academic data

1. Reconcile the current 48 migration filenames with the intended production project's migration history and full schema before applying anything. Instance A's local ledger is verified in the Phase 13.5 report; it does not prove a new production project's history. Do not use reset, automatic migration push, dashboard SQL edits, repair, or history rewrites as a shortcut.
2. Apply only reviewed additive migrations through a staged migration pipeline: disposable schema replay, staging backup, exact target/ledger assertion, SQL review, migration-specific tests, explicit change window, pre/post snapshots, and a documented stop/rollback decision. Prefer forward-fix for schema changes; don't assume reversing a migration can restore user data.
3. Confirm all RLS policies, roles/grants, `ensure_rls` event trigger and function ownership/security semantics, owner-scoped private Storage paths, Auth callback URLs, quotas, and protected answer tables against the reviewed baseline.
4. Seed only the approved clean curriculum. Clean installs have 114 unique lessons; instance A preserves 126. Keep the shared mock-exam bank without approved questions until authorized academic reviewers approve sufficient unique questions. Never copy synthetic approvals into staging/production.
5. Verify Registration/Login/logout/recovery, owner-scoped reads/writes, cross-account denial, private object upload/download, Smart Notes revisions, OCR, Learning/Exam modes, Adaptive Review, and no-AI fallbacks with synthetic users in staging.

## Pre-deployment checklist

- [ ] Next.js official security release applied; full test, lint, typecheck, audit, build and authenticated browser suite pass on target runtime.
- [ ] The selected platform supports Next.js server components, Server Actions, dynamic Auth cookies and required request/body/function limits; deployment adapter, secrets, environment variable timing, callback URLs and monitoring are tested in staging.
- [ ] Supabase schema/ledger equality, RLS/function/grant/trigger security, private Storage, quota config and verified curriculum seed are signed off by the database owner.
- [ ] Academic reviewer role is least-privilege, named reviewer authorization is recorded, sufficient unique examination questions are genuinely approved/published, and 60/120/180 presets are end-to-end tested with real reviewed content.
- [ ] Private data exports and database/storage object backups are fresh, encrypted, checksummed, restore-tested in a separate environment, and approved RPO/RTO are recorded.
- [ ] Secret inventory is redacted and environment-specific; no test/mock flags or private credentials occur in build output, browser chunks or logs.
- [ ] Production logging/redaction, uptime/error/latency alarms, retention, incident owner and support contact are configured. Logs must not contain learner text, OCR content, provider prompts/responses, credentials, tokens or answer keys.
- [ ] No external AI integration is active without separate approval, current terms/privacy review, hard spend limits and token/cost accounting.

## Release, rollback and recovery

**Application rollback:** retain the last known-good immutable artifact and deploy identifier. On a bad release, route traffic back to that artifact using the platform's documented rollback; keep database changes forward-compatible. Verify auth, RLS, error rate, Storage and learning flows after rollback.

**Database recovery:** take and verify a fresh encrypted pre-change PostgreSQL backup and a separate Storage object backup before schema/data changes. Restore into a new isolated project first, never over a live system just to diagnose. Compare migration ledger, schema objects, grants, policies, triggers, 126/114 lesson expectations appropriate to the environment, question-bank approval state, record counts, and object hashes. Obtain explicit data-owner authorization before any production restore. If only an additive schema migration fails, stop and assess; do not reset or automatically roll back data.

**Storage:** Supabase database backups contain Storage metadata but not the object bytes. A complete recovery needs a separate encrypted export/copy of object bytes and metadata, plus checksum and owner-path verification. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)

**Configuration:** restore environment values from the approved secret manager, not a database dump. Reissue any exposed credential; do not restore a known-exposed key. Verify only secret version/rotation metadata in reports.

## Backup evidence and remaining operator work

The Phase 12.6D record documents a successful encrypted database and Storage backup restoration to an isolated environment, including owner/function/event-trigger and security-equivalence checks. That is historical evidence for those archives; this Phase 13.5 work did not repeat a restoration. It does not establish an ongoing schedule, retention period, key-rotation owner, current backup freshness, or recovery-time objective. The Supabase hosted backup product excludes Storage object bytes. Before production, an operator must document backup frequency/retention, encryption/key ownership, separate Storage object export/checksums, recovery point/time targets, and a fresh isolated restore rehearsal.

## Monitoring and operational limits

Use platform/Supabase health and structured application logs, but redact learner/content fields. Alert on auth failures, Server Action error rates, RLS violations, Storage errors, DB saturation/connection pressure, latency and backup age. Configure rate limits at both the platform edge and application/database layer. Run regular dependency/security review, secret rotation and restore drills. Do not assume Supabase database backup coverage includes files or that a passing local build proves production capacity.
## Phase 13.6 release checkpoint — 11 December 2026

The current development branch is at baseline `95d35b9`. A clean locked installation and deterministic regression pass locally, but do not use this as production approval. Node 26.15.0 is patched for the 9 December Node.js advisory. Next.js 16.5.0's announced 15 December 16.5.x security release is still pending; recheck the official release, apply its published compatible patch, and repeat tests, audits, lint, build, RLS checks, and authenticated browser acceptance before any production decision. ESLint 9.39.5 is EOL; replace only with a maintained version compatible with the selected Next.js ESLint config.

Keep `AI_ENABLED=false` and `AI_EXTERNAL_REQUESTS_ENABLED=false`. A local Groq credential is configured but was not read or used; do not infer provider acceptance from mocked unit tests. No live provider request was made. Keep all learner content and candidate questions out of provider requests until there is separately approved privacy/legal review, current terms, spend limit and token/dollar accounting, and a tested authenticated consent flow.

### Disposable b8e1 operator recovery

At this checkpoint, the database container `supabase_db_crimprep-p1211-b8e1` is running/healthy, but the old local project configuration directory at `%LOCALAPPDATA%\Temp\crimprep-phase1211-independent-b8e1` is missing and the Supabase CLI command is not installed. REST, Auth, Storage, Kong, and Inbucket containers are retained and stopped; API port 57021 is closed. The previously exposed test credential remains unverified and must not be reused.

1. Restore the original **b8e1 project configuration only** from its approved local backup. Verify its project ID is `crimprep-p1211-b8e1`, API port 57021, database port 57022, and Docker context is local. Do not initialize a replacement project, run migrations, reset the database, or remove the volume.
2. Use the supported local key/JWT rotation workflow for this existing disposable project to revoke the exposed credential and materialize replacement test-only values in its private local configuration. Do not copy values into chat, command history, Git, logs, screenshots, or the instance-A `.env.local`. Do not run commands that print existing secrets to the console.
3. Through a local script that reads keys from a protected secret input, verify the old credential is rejected and the replacement reaches only `http://127.0.0.1:57021`. Report only the redacted HTTP status and rotation completion; neither key is needed in the acceptance report.
4. After rotation is verified, start only the existing required b8e1 REST, Auth, Storage, and Kong containers. Keep Inbucket stopped unless an email workflow specifically requires it. Wait for healthy checks and verify API/Auth/Storage health before opening the test app configured exclusively for b8e1.
5. Run the gated browser cases with synthetic learners/reviewers and synthetic question fixtures only. Remove only the exact test-created records after verifying their IDs and owner scope. Never transfer synthetic approval or publication to instance A.

If no supported local key/JWT rotation procedure is available for the restored project, stop before starting API/Auth/Storage/Kong and ask the Supabase environment owner to supply the supported method. Do not change container environment manually or weaken security to get tests running.

Production remains NO-GO pending the Next.js patch and post-patch verification, authenticated acceptance, genuine academic review and weighted question inventory, fresh database plus Storage recovery evidence, production secret ownership, monitoring/rollback and all inherited release gates. Detailed matrix: [Phase 13.6 final acceptance](./PHASE13_6_FINAL_SYSTEM_ACCEPTANCE.md).
