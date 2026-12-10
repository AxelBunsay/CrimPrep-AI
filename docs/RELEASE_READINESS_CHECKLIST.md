# Release Readiness Checklist

**As of 10 December 2026 (Asia/Manila)**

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

- [ ] Upgrade the local/runtime image to compatible Node.js **26.15.0** (published 9 December as a HIGH-severity security release) and npm **11.21.3**. The current workstation reports Node 26.9.0 / npm 11.19.1, below the package's declared `node >=26.14.0 <27` and `npm >=11.21.3 <12` requirements. Re-run clean installation, tests and production build under the supported toolchain. See the official [Node.js 26.15.0 release](https://nodejs.org/en/blog/release/v26.15.0) and [December security advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases).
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
