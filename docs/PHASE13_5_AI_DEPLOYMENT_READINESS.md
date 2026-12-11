# Phase 13.5 — AI Integration and Deployment Readiness

**Date:** 11 December 2026 (Asia/Manila)  
**Branch:** `development`  
**Verified baseline:** `bdc2305` (`feat(phase-13.4): strengthen security verification and reconcile database policy integrity`)  
**Scope:** repository/local instance A and retained disposable b8e1 inventory only. No remote, cloud, production, paid provider, deployment, commit, or migration change.

## Outcome

- **Local technical readiness:** **GO for continued development and deterministic learning flows**, with authenticated local browser evidence still deferred and the Next.js patch not yet published.
- **AI configuration readiness:** **NO-GO for provider activation.** External AI remains disabled; the no-cost Groq model allowlist is empty, paid models are not authorized, dollar/token budget accounting is not implemented, and other provider adapters are disabled stubs.
- **Genuine external AI acceptance:** **NOT TESTED / NO-GO.** No API request, account lookup, subscription or private data transfer was made. All provider behavior tests use deterministic mocks.
- **Production deployment:** **NO-GO.** Upcoming Next.js security release, authenticated release checks, academic approval/content readiness, provider privacy/cost gates (if later requested), and inherited Phase 11 operational gates remain.

## Recovered state and runtime

The existing `development` branch was at exactly `bdc2305`. No prior edits were discarded. The only unrelated path was the user's untracked `.vscode/` directory; it remains untouched. Dependency manifests/lockfile, migrations, and `.vscode/settings.json` were not changed.

Normal PowerShell PATH still resolves the machine Node/npm (previously observed as 26.9.0/11.19.1). New `scripts/runtime/activate-node.ps1` provides process-local activation by dot-sourcing it from repository root. It checks the per-user `%LOCALAPPDATA%\Programs\CrimPrepAI\node-v26.15.0` installation and exact versions before prepending that directory to the current process PATH. Verified command resolution is Node `v26.15.0`, npm `11.21.3`; system PATH is unchanged. A PowerShell parser issue found on first use was corrected and activation then passed.

## Security verifier and database preservation

The RLS verifier now resolves the effective Docker context, validates the local endpoint and matching environment overrides, rejects TLS/host/context disagreement, strips endpoint override variables from child commands, pins all container operations to one context, validates the exact container ID/name/Compose project/running state/5432 host port, and connects only by the inspected immutable container ID. It rejects unauthorized target names before Docker access, runs a repeatable-read read-only transaction with rollback, requires exactly 100 policies across `public` and `storage`, and requires the full migration ledger.

An initial ledger check exposed a verifier sorting defect, not data drift: `localeCompare(..., {numeric:true})` misplaced the repository's variable-width 12/14-digit migration identifiers relative to PostgreSQL's lexical text ordering. The utility now uses explicit lexical ordering matching `ORDER BY version::text`. A regression test covers this case. The corrected verifier completed three stable read-only instance-A passes: 48 migrations (`202612020001`–`202612100014`), 100 policies, canonical SHA-256 `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`, historical current-query MD5 `7a5f5565b395730a551a8eb71d0353ed`, PostgreSQL 17.12. No policy, grant, function, trigger, migration, application row, or storage object changed.

A separate repeatable-read read-only aggregate query observed 126 lessons, 608 knowledge-check mappings, 620 question candidates, seven assessment attempts, 92 public policies plus 8 Storage policies and 48 migrations. The prior documented content SHA-256s remain the retained comparison baseline (lessons `6d60c586b1a77df67397567add9f20d6aba3d2bcba7161f29f4e72f527f9c27e`; mappings `d5e59c241c014b60079576cdac6f272bc57e36e96a857c8019bd1e1b13628eea`; candidates `d5b2bb954abfb123e95557fd75cd560a82cf76c2e8078147ff4d089a047a9685`). No content dump or data write was performed. Exact policy definitions match previous Phase 13.4 A/replay evidence; no RLS policy modification was made here.

## AI architecture review and changes

The existing architecture uses a server-only provider interface, strict configuration parsing, a Groq adapter, persistent per-user/application request quotas, attempt accounting, timeouts, retry/circuit behavior, prompt-injection screening, source-restricted prompts, Zod schemas and protected private answer storage. The test mock is isolated by its existing environment/project gate. No automatic publication path was added; academic reviewer authorization and question publication controls remain unchanged.

Deterministic Learning/Exam scoring, mistake review, flashcards, analytics, Adaptive Review and weekly planning remain independent of provider availability. Smart Notes OCR uses local Tesseract.js/WASM. Question/essay drafting and generated explanations need an external model, so that portion remains unavailable while AI is disabled.

Official Groq documentation reviewed on 11 December lists the candidate GPT-OSS models as paid at $0.17/$0.36 and $0.33/$0.71 per million input/output tokens, and Qwen at $0.80/$4.00; these identifiers were previously described as candidates, not proven free models. The actual account entitlement was not queried. The application now uses an empty no-cost model allowlist, rejects paid/non-Groq/fallback configurations, adds an independent `AI_EXTERNAL_REQUESTS_ENABLED=false` gate, requires request-level consent, and retains `AI_ENABLED=false`. The UI states that generations are unavailable and generated explanations may be inaccurate. [Groq model prices](https://console.groq.com/docs/models)

The adapter now caps a response by streaming at 128 KiB, rejects malformed/empty JSON responses, respects the configured output-token ceiling, and treats 429 as a circuit-opening fallback condition without retrying that limited provider. Prompt JSON is codepoint-safe, valid JSON, <=16,000 characters, and includes only the selected source IDs/content and consented bounded notes. Account identifiers, credentials, profiles, other learners' rows, and existing assessment answer keys are excluded. Prompt injection tests are heuristic/mocked, not live-model assurance. Groq states that reliability/abuse investigations may retain request data up to 30 days and data is located in the US, so legal/privacy assessment is required before activation. [Groq data practices](https://console.groq.com/docs/your-data)

**Cost control limitation:** quotas count requests, not tokens/dollars; no hard budget meter/reconciliation exists. Since every live model is blocked and both feature flags remain false, this limitation does not permit current provider spending. It must be corrected before any future AI activation. Full inventory and setting procedure: [AI Provider Configuration](./AI_PROVIDER_CONFIGURATION.md).

## Environment and deployment readiness

`.env.example` now documents the independent AI external-request gate and token ceiling; all provider secrets remain blank. AI configuration validates booleans, provider/model values, request/output limits, quotas and unknown fallbacks. `src/lib/env.ts` contains corresponding schema bounds but is not a central startup import, so production needs a redacted deployment preflight. Keep local, isolated test, staging and production values separate. Full sensitive/public/server-only inventory is in [AI Provider Configuration](./AI_PROVIDER_CONFIGURATION.md).

The app depends on Node server rendering/actions, Auth cookies, private Supabase Storage and browser WASM OCR; static export is unsuitable. A Node.js server supports all documented Next.js features; adapter support varies. Platform function duration/memory limits, browser OCR limits, production Auth redirects, exact secrets, monitoring, RPO/RTO and capacity remain to be tested against a selected platform. No project was created or deployed. The [Production Deployment Runbook](./PRODUCTION_DEPLOYMENT_RUNBOOK.md) contains staged migration, setup, backup, rollback and recovery procedures.

Historical Phase 12.6D evidence records successful restoration of encrypted PostgreSQL and Storage archives into an isolated environment with security equivalence checks. That evidence was reviewed but not repeated. Current hosted Supabase database backups do not include Storage object bytes; backup procedures require separate object archives and checksum/privacy verification. Ongoing schedule, key rotation, RPO/RTO and a fresh restore rehearsal remain operator requirements. [Supabase backup scope](https://supabase.com/docs/guides/platform/backups)

## Disposable environment and authenticated testing

The isolated b8e1 PostgreSQL container is healthy and retained. Its API, Auth, Storage and Kong containers are stopped. The last known exposed test credential remains unverified/reissue-pending. No credential was printed, extracted, used, or tested, and no synthetic account was created. A supported local rotation workflow was not available without inspecting restricted key material, so I did not bypass that restriction; with the supporting services stopped, authenticated browser/provider-data acceptance could not be completed safely. Operator action: reissue the b8e1 disposable test key/JWT material using the supported local configuration workflow, confirm the prior key is rejected without logging either value, start only required isolated services, then run synthetic registration/login/owner isolation/private Storage and representative study-flow tests. Never use instance A/real credentials for this.

The containers and scratch directories were not cleaned or deleted. Inventory: stopped `supabase_storage_crimprep-p1211-b8e1`, `supabase_rest_crimprep-p1211-b8e1`, `supabase_inbucket_crimprep-p1211-b8e1`, `supabase_auth_crimprep-p1211-b8e1`, `supabase_kong_crimprep-p1211-b8e1`; healthy retained `supabase_db_crimprep-p1211-b8e1`. The two previously documented folders under `%LOCALAPPDATA%\Temp` are `crimprep-phase1211-independent-a7c2` and `crimprep-phase1211-independent-b8e1`. A prior recursive cleanup was blocked; no alternate deletion route was used. If cleanup is separately allowed, verify exact folder identity in File Explorer and do not follow/remove the `b8e1\app\node_modules` junction target or the database volume.

## Security advisory review

| Component | Current finding (11 Dec 2026) | Action/status |
|---|---|---|
| Node.js | Official 9 Dec security release is available as 26.15.0; includes high-severity fixes. | Installed per-user and effective runtime verified. [Official advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) |
| Next.js | Installed 16.5.0. Official notice schedules 8 high, 1 medium and 1 low vulnerabilities for 15 Dec on 16.5.x. | Not yet published. Production blocker; apply published patch after release and run full regression. [Advance notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026) |
| React | Installed React/React DOM 19.3.1; no newer React security notice identified in the official [React blog](https://react.dev/blog) during this review. | No upgrade indicated by reviewed official materials; recheck with Next.js release. |
| Supabase JS/SSR | Locked `@supabase/supabase-js` 2.120.0 / `@supabase/ssr` 0.12.7; current GitHub advisory page has no published Supabase JS advisory. | No compatible security upgrade required from advisory check; full npm audit also zero. [Supabase JS security page](https://github.com/supabase/supabase-js/security) |
| ESLint | ESLint 9.39.5 line is EOL since 6 Aug 2026; ESLint 10 is current. Locked Next ESLint plugins in this project do not support ESLint 10 peer range. | Keep compatible existing stack; do not force incompatible upgrade. Toolchain modernization remains a release-process requirement. [ESLint support](https://eslint.org/version-support/) |
| npm dependency tree | `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities. | Pass; no manifest or lock change. |
| Registry signatures | Rechecked via `npm audit signatures`. | Results recorded below after completion. |

## Verification results

- Full Vitest: **286 passed across 37 files**, improving the 258-test baseline. Covers prompt construction/injection, mock provider, schema validation, timeout/retry/circuit/fallback and quotas, config/auth gates, Groq adapter behavior with mocked `fetch`, and RLS target guard.
- TypeScript: passed.
- ESLint: passed after correcting one new JSX apostrophe error. Four prior warnings remain only in unrelated `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`; no lint rule or unrelated hook was changed.
- Production build: passed with Next.js 16.5.0/Turbopack; compile **7.0 s**, TypeScript phase **18.9 s**, and all **31** static pages generated in **2.9 s**. These phase timings are not a comparable end-to-end cold build baseline or production performance/load measurement.
- Public Playwright: **7/7 passed** (`landing.spec.ts`, `auth.spec.ts`) across landing, auth route rendering, unauthenticated protected-route redirects and 390/768/1024/1440 widths. No account was created. Authenticated suites remain gated pending safe disposable credential rotation and services.
- Full and production npm audit: **0 vulnerabilities** each.
- RLS verifier: **3 stable read-only passes**, 100 policies, 48 repository/database ledger entries, no persistent change. A regression catches unauthorized target use before Docker, environment override mismatch, remote endpoint, wrong container/port, wrong catalog scope/count, and migration sort ordering.
- Instance-A aggregate inventory: 48 migrations, 100 policies (92 public/8 Storage), 126 lessons, 608 mappings, 620 QA candidates, 7 assessment attempts. Only rollback-only/read-only transactions were used.
- Git diff integrity and exact changed-file list are recorded in the final report after documentation is complete. No commits, pushes, merges, deployments, resets or schema changes.

## Changed files

Application/configuration: `.env.example`, `scripts/runtime/activate-node.ps1`, `scripts/security/verify-rls.mjs`, `scripts/security/rls-target-guard.mjs`, `src/app/actions/review-workspace.ts`, `src/app/actions/tos-review.ts`, `src/components/review/review-studio-form.tsx`, `src/lib/ai/authorization.ts`, `src/lib/ai/engine.ts`, `src/lib/ai/prompt.ts`, `src/lib/ai/provider-adapters.ts`, `src/lib/ai/provider.ts`, `src/lib/env.ts`.

Tests: `tests/unit/ai-authorization.test.ts`, `tests/unit/ai-engine.test.ts`, `tests/unit/env.test.ts`, `tests/unit/final-phase7-security.test.ts`, `tests/unit/groq-provider.test.ts`, `tests/unit/rls-target-guard.test.ts`.

Documentation: `docs/PHASE13_5_AI_DEPLOYMENT_READINESS.md`, `docs/AI_PROVIDER_CONFIGURATION.md`, `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`, plus updates to the roadmap, release checklist, final acceptance report and database security verification procedure.

## Remaining operator actions

1. Safely reissue the disposable b8e1 credential; prove the former value rejected without printing either secret; restore API/Auth/Storage/Kong and run only synthetic authenticated tests.
2. On/after 15 December, install the compatible official Next.js 16.5.x security release and rerun full tests, security, build and browser acceptance.
3. Provide an ESLint/Next plugin compatible supported toolchain before production release.
4. Obtain real qualified reviewer authorization and genuinely approve sufficient unique mock-exam content; keep zero approved questions until completed.
5. Define provider retention/transfer approvals, token/cost metering and hard spend cap before any separate AI activation approval. Keep external AI disabled meanwhile.
6. Select a hosting/Supabase platform and verify auth callback, runtime limits, private Storage, monitoring, backup cadence/encryption/key custody, Storage object backups, RPO/RTO and fresh isolated restore rehearsal.

No Phase 13.6 work was started.
