# Release Readiness Checklist

**As of 11 December 2026 (Asia/Manila)**

**Current release verdict: NO-GO**

## Verified locally

- [x] Development branch and Phase 12.10 committed baseline preserved.
- [x] Reproducible `npm ci`; audit reports 0 known vulnerabilities.
- [x] Registry signature audit: 683 verified signatures; 212 verified attestations.
- [x] Full Vitest baseline: 251/251 passed.
- [x] TypeScript validation passed.
- [x] ESLint passed with 0 errors; 4 previously existing unused-symbol warnings documented.
- [x] Production build passed; 31 generated pages/routes; 20.06-second wall time.
- [x] Public browser suite: 7/7 passed.
- [x] Prior instance-A database security assertions passed without persistent changes; Phase 13.3 made read-only catalog/count checks only.
- [x] All 48 migration files match instance-A and independent fresh PostgreSQL ledgers.
- [x] Phase 12.11 recorded a prior 100-row policy-catalog comparison against fresh replay; that historical result is retained, while the Phase 13.3 aggregate-hash discrepancy means current exact equivalence is unconfirmed.
- [x] Instance A preserved: 126 lessons, 608 mappings, 620 QA candidates, 7 existing attempts.
- [x] AI remains disabled; synthetic users, reviewer assignments, QA versions, approvals, and published test questions are absent.
- [x] Current mock-exam unavailable gate remains active with zero approved/published questions.
- [x] Phase 13.3 read-only academic inventory: 620 candidates, 442 review-required, 178 unsupported-format failures, zero approved/published; see `PHASE13_3_ACADEMIC_CONTENT_VERIFICATION.md`.
- [x] PRC Resolution 02 (s. 2024), all six official Annex A TOS documents, and the Criminology-specific Resolution 06 (s. 2025) amendment reviewed; app-to-TOS mapping gaps are documented and remain a human curriculum-review requirement.
- [x] Academic reviewer assignment remains unassigned; no synthetic or genuine approval was introduced.
- [ ] Reconcile the exact RLS fingerprint discrepancy before claiming current policy-row equivalence: the documented query returned `7a5f5565b395730a551a8eb71d0353ed` in the Phase 13.3 read-only check, while the Phase 12.11 report says it returned `5a6a128ae481fb3678b473d707f46df7`. The policy count remains 100; Phase 13.3 did not compare policy rows or change policies.
- [x] Independent disposable API/Auth/Storage and app HTTP acceptance passed; stack used only on ports 57021/57022 and stopped afterward.
- [x] Fresh registration/login, owner-only Learning Mode records, private Smart Notes Storage, and cross-account denial passed.
- [x] Three isolated Phase 12.7 browser tests passed with 180 owner-scoped synthetic fixture questions: 60/120/180 allocation and scoring, player, offline recovery, concurrent submission, snapshot protection, and history.
- [x] Synthetic accounts, reviewer assignments, question versions, exam attempts and Storage objects were removed from the disposable database.
- [x] Temporary containers were stopped without deleting them or the database volume; both scratch project folders remain because prior cleanup was blocked.

## Required before full system sign-off

- [ ] Obtain genuine academic review and publish sufficient unique shared questions; synthetic technical fixtures do not count as academic review or production content.
- [ ] Re-run all shared real mock presets with reviewed content, including timer, scoring, history and security. Do not treat isolated synthetic capacity checks as real-content preset acceptance.
- [ ] Keep real reviewer assignment unassigned until a named account is explicitly authorized; then verify least-privilege and cross-account controls.
- [ ] Reconcile the Phase 11 release checklist and obtain the required production evidence using the separately approved process.

## Security releases to track

- [x] Install and use per-user Node.js **26.15.0** (published 9 December as a HIGH-severity security release) and npm **11.21.3**. `scripts/runtime/activate-node.ps1` verifies and activates them in the current PowerShell process only; system PATH is unchanged. A clean locked install and tests/build passed in the preceding Phase 13.4 run; Phase 13.5 reran full tests/build with no dependency changes. See the official [Node.js 26.15.0 release](https://nodejs.org/en/blog/release/v26.15.0) and [December security advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases).
- [ ] On or after 15 December, review the official [Next.js December security notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026), install the compatible 16.5.x security patch, and run the full regression/build/security suite. The announced patch covers eight high, one medium, and one low Next.js issues; details were not yet published at this checkpoint.
- [ ] Re-run dependency audits and signature verification after either runtime/framework update.

## Phase 13.3 academic content checkpoint

- **Technical content inventory and preparation:** GO for the read-only audited catalogue and documented review queue; no safely supportable question correction was produced.
- **Genuine academic readiness:** NO-GO. The official TOS crosswalk needs qualified review, 442 versions need genuine review, 178 need a reviewer disposition/revision, and no question is approved or eligible.
- **Mock presets:** unavailable. Current subject-weighted shortages equal the full 60/120/180 target; do not count review-ready candidates as exam inventory.
- **Learning Library:** all 126 lesson records are structurally complete and their 608 mappings are linked; academic accuracy, currency, and source-to-claim verification remain human-review work.
- **Fresh security/runtime sign-off:** NO-GO until the recorded RLS hash discrepancy is reconciled, then verification is repeated under the declared Node/npm baseline.

## Final decisions

- **Local development on existing instance A:** prior application acceptance remains documented; current exact RLS equivalence and supported runtime are **NO-GO for fresh security/release sign-off** pending reconciliation and re-verification. The read-only content inventory completed; its real mock bank remains unavailable pending academic review.
- **Independent fresh install:** GO for required core API/Auth/Storage/app acceptance. Optional services were excluded due host resource limits; containers and volume are retained in stopped state.
- **Mock examination technical capacity:** GO for disposable synthetic 60/120/180 testing; no shared content was enabled.
- **Academic content readiness:** NO-GO until a real reviewer approves enough unique questions against the current PRC TOS.
- **Production release:** NO-GO until compatible runtime/framework security patches, post-patch verification, academic content readiness and Phase 11 production evidence pass.

Do not reset a database, touch instance B/default Supabase, enable an AI provider, or release/deploy as part of this checklist without separate authorization.

## Phase 13.4 security reconciliation - 10 December 2026

This section supersedes earlier checklist statements that current exact policy equivalence was unconfirmed. It does not resolve the provenance of the older MD5 value.

- [x] Per-user Node.js 26.15.0 / npm 11.21.3 verified. No system PATH or unrelated runtime changes.
- [x] `npm ci` from the existing lockfile; npm full and production audits: 0 findings; signature audit: 683 signatures and 212 attestations verified.
- [x] All 100 A/replay policy records compared by exact canonical fields and individual SHA-256; 3 stable reads; 0 missing/added/modified. Canonical hash on both: `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`.
- [x] Instance-A read-only inventory: 48 migrations, 100 policies, 126 lessons, 608 mappings, 620 candidates, 7 attempts.
- [x] Isolated replay RLS/function/answer-key/Storage assertions passed.
- [x] Vitest 258/258; TypeScript; lint (0 errors, 4 existing warnings); production build; public Playwright 7 passed.
- [ ] Historical MD5 `5a6a128ae481fb3678b473d707f46df7` remains unexplained. Current legacy query yields `7a5f5565b395730a551a8eb71d0353ed` on both targets. Search-path settings change the legacy representation; historical session provenance is unavailable. See `DATABASE_SECURITY_VERIFICATION.md`.
- [ ] Install the published compatible Next.js 16.5.x security patch after the official 15 December release; rerun full regression/security tests.
- [ ] Replace EOL ESLint 9 only when the locked Next ESLint plugin peer ranges support a current compatible version; do not force the upgrade.
- [ ] Reissue the disposable b8e1 test key through local configuration before future authenticated testing; it appeared in tool output during a blocked attempt and was not used or written to Git.
- [ ] Phase 13.4 authenticated browser test was not repeated; 18 gated tests remain skipped in the public-only suite. Reuse prior authenticated evidence only for unchanged workflows.

### Phase 13.4 decisions

- **Local security verification:** GO for continued development; exact A/replay policy equivalence and data inventory passed. Historical MD5 provenance and EOL lint tooling remain limitations.
- **Production release:** NO-GO pending the Next.js patch and post-patch acceptance, compatible lint tooling, genuine academic approval/content, and inherited Phase 11 release gates.

## Phase 13.5 current checkpoint â€” 11 December 2026

This section supersedes earlier checklist statements about supported local runtime and current instance-A RLS verification. It does not supersede the production blockers below.

- [x] Existing `development` branch and `bdc2305` baseline verified; `.vscode/` left untouched.
- [x] Per-user runtime activation: Node 26.15.0/npm 11.21.3; process PATH only; system PATH unchanged.
- [x] 286/286 Vitest tests across 37 files; TypeScript passed; ESLint 0 errors and four pre-existing modernization-hook warnings.
- [x] Production build passed: Turbopack compile 7.0 s, TypeScript phase 18.9 s, 31 static pages generated in 2.9 s. This is not an end-to-end production latency/load measure.
- [x] Public browser checks: 7/7; landing/auth route rendering, unauthenticated protected redirects, responsive 390/768/1024/1440 widths. Authenticated checks were not run.
- [x] `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities; signature audit: 683 verified signatures and 212 attestations.
- [x] Three stable read-only instance-A RLS passes: 48 migrations, 100 policies, canonical SHA-256 `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`; migration inventory 126 lessons, 608 mappings, 620 QA candidates, 7 attempts.
- [x] Verifier regression fix for mixed-width migration version sorting; Docker endpoint/context/container/port/catalog/target guards covered by unit tests.
- [x] AI remains disabled with empty no-cost model allowlist, independent external-request switch false, no account/model/API call; generated questions remain behind academic approval/publication controls.
- [ ] Authenticated disposable flow: reissue previously exposed b8e1 test key using approved local workflow without printing either key, then start only isolated API/Auth/Storage/Kong and run synthetic tests. Current services are stopped; no account was created or credential used.
- [ ] After the official 15 Dec Next.js 16.5.x security release publishes, upgrade to the compatible patched version and rerun full suite/build/security/browser checks.
- [ ] Resolve ESLint 9 EOL tooling with a supported `eslint-config-next`/plugin-compatible release; do not force ESLint 10 into current peer constraints.
- [ ] Define token/dollar metering, hard spend cap, provider privacy/legal approval and genuinely tested no-cost eligibility before any separate AI activation approval.

### Phase 13.5 verdicts

- **Local deterministic technical readiness:** GO for continued development; authenticated browser evidence remains pending.
- **AI configuration readiness:** NO-GO for live activation; model, privacy, budget and cost-accounting approval are absent.
- **Genuine external AI acceptance:** NO-GO / not tested; all provider runs were deterministic mocks.
- **Production deployment:** NO-GO pending post-Next.js patch acceptance, authenticated release tests, academic readiness, operational backup/monitoring evidence, and inherited Phase 11 gates.

Full details: [Phase 13.5 report](./PHASE13_5_AI_DEPLOYMENT_READINESS.md), [AI provider configuration](./AI_PROVIDER_CONFIGURATION.md), and [production deployment runbook](./PRODUCTION_DEPLOYMENT_RUNBOOK.md).
## Phase 13.6 final acceptance — 11 December 2026

- [x] Existing `development` branch and latest Phase 13.5 baseline `95d35b9` verified; existing untracked `.vscode/` untouched.
- [x] Per-user runtime active: Node 26.15.0 / npm 11.21.3.
- [x] Clean `npm ci` from unchanged lockfile: 677 packages added; install audit 0 vulnerabilities.
- [x] Full Vitest after clean install: 286/286, 37 files. TypeScript passed.
- [x] ESLint: 0 errors, four existing unused-symbol warnings in the unrelated modernization hook; no rules were weakened.
- [x] Production build: Next.js 16.5.0; 31/31 pages; warm run compile 2.3 s, TypeScript 5.7 s, page generation 1.277 s. These are build-stage timings, not load testing.
- [x] Public Playwright: 7 passed, 0 failed.
- [ ] Authenticated/local browser: 18 gated scenarios skipped. The b8e1 key was not rotated; project config folder is missing and Supabase CLI is unavailable. Do not count prior phase evidence as current rerun.
- [x] Full and production-only npm audits: 0 vulnerabilities; package signature audit: 683 verified signatures and 212 attestations.
- [x] Current advisory review: Node 26.15.0 includes 9 Dec security release; React 19.3.1, Supabase JS 2.120.0 / SSR 0.12.7. No current npm audit finding.
- [ ] Next.js 16.5.x security patch announced for 15 Dec; recheck after publication, patch compatibly, then rerun full verification.
- [ ] Replace EOL ESLint 9.39.5 with a compatible maintained ESLint/Next plugin toolchain; no forced ESLint 10 upgrade.
- [x] Three stable, read-only A/replay canonical RLS comparisons: 100 identical policies and equal 48-version ledgers; canonical SHA-256 `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`; no drift.
- [x] Current read-only A counts: 126 lessons, 608 mappings, 620 candidates (442 review-required / 178 invalid), seven attempts; 0 approved/published/synthetic items, 0 reviewer assignments; 4 Storage objects.
- [ ] Academic review: complete PRC crosswalk, assign qualified reviewers, correct unsupported candidate formats through new reviewed revisions, and approve/publish enough unique questions for weighted presets.
- [ ] Restore b8e1's original local project configuration from approved backup. Rotate/revoke the exposed disposable key/JWT through the supported local workflow and verify rejection of the former key without exposing either value. Only then start the existing isolated REST/Auth/Storage/Kong containers and run gated tests with synthetic data.
- [ ] Production: fresh backup plus separate Storage object backup and restore rehearsal, documented RPO/RTO, environment secrets/ownership/rotation, production auth/storage/rollback, monitoring and error ownership, and all inherited Phase 11–13.5 gates.
- [ ] Preserve the unresolved Phase 13.1 manual walkthrough status; no authoritative artifact was present in repository docs, so it is not accepted by inference.

**Phase 13.6:** local deterministic development GO with limitations; full acceptance, academic readiness, AI activation, and production NO-GO. See [the acceptance report](./PHASE13_6_FINAL_SYSTEM_ACCEPTANCE.md).
- [x] Phase 12.9 database security assertions passed against instance A in a transaction configured read-only and rolled back.

## Phase 13.6A authenticated closure - 11 December 2026

- [x] Existing branch/runtime preserved; Supabase CLI 2.122.1 invoked via supported npx workflow without manifest changes.
- [x] Existing b8e1 services left untouched: DB healthy on 57022; Auth/REST/Storage/Kong/Inbucket remain stopped; exposed test credential remains unrevoked and unused.
- [x] New p136a project isolated by project ID and ports; project folder, database/Storage volumes, and a dedicated loopback-bound Docker network are retained. No synthetic accounts, questions, or Storage files were created.
- [ ] Independent fresh JWT/API credentials: stock local CLI ignored process overrides and retained its shared default JWT. Do not use this stack for authenticated tests until a supported unique-key setup is provided.
- [ ] Clean fresh replay: migration `202612040004_phase10_rls_auto_enable_grants.sql` fails because blank CLI DB has no `public.rls_auto_enable()`. Create a new independently keyed disposable DB, verify its empty ledger/schema, apply the guarded local-only bootstrap there, then replay all 48 unchanged migrations. Do not reset the partial p136a DB.
- [ ] All 18 gated Playwright scenarios remain unpassed. Run the five fresh-stack/Phase 12.7/Phase 13.2 scenarios only after isolation and migration gates pass. Do not redirect the remaining 13 A-specific tests to another target.
- [ ] Authenticated AI consent and deterministic provider authorization remain untested; keep `AI_ENABLED=false` and make no external AI requests.
- [x] Existing Phase 13.6 evidence is retained: 286/286 unit baseline, TypeScript, lint (0 errors/four existing warnings), production build, 7/7 public Playwright, 48 migrations/100 policies and read-only inventory on A. These are reused results, not new 13.6A reruns.
- [x] AGENTS.md generated Next.js reminder preserved; original rules and unrelated `.vscode/` changes untouched.

**Phase 13.6A:** local technical baseline GO with limitations; authenticated functional acceptance NO-GO; academic readiness NO-GO; external AI activation NO-GO; production deployment NO-GO. See [the Phase 13.6 report](./PHASE13_6_FINAL_SYSTEM_ACCEPTANCE.md).