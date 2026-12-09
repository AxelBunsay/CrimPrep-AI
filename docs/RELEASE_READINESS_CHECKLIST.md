# Release Readiness Checklist

**As of 9 December 2026 (Asia/Manila)**  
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
- [x] Current instance-A database security assertions passed without persistent changes.
- [x] All 48 migration files match instance-A and independent fresh PostgreSQL ledgers.
- [x] Current policy catalog compared row by row against fresh replay; 100 definitions equal.
- [x] Instance A preserved: 126 lessons, 608 mappings, 620 QA candidates, 7 existing attempts.
- [x] AI remains disabled; synthetic users, reviewer assignments, QA versions, approvals, and published test questions are absent.
- [x] Current mock-exam unavailable gate remains active with zero approved/published questions.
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

- [ ] Recheck the official [Node.js release index](https://nodejs.org/dist/index.json) and [9 December 2026 security notice](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases). The official notice still described the scheduled HIGH-severity fix as forthcoming; Node 26.14.0 was the latest listed 26.x version and no compatible December patch was available at the 9 December check.
- [ ] On or after 15 December, review the official [Next.js December security notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026), install the compatible 16.5.x security patch, and run the full regression/build/security suite. The announced patch covers eight high, one medium, and one low Next.js issues; details were not yet published at this checkpoint.
- [ ] Re-run dependency audits and signature verification after either runtime/framework update.

## Final decisions

- **Local development on existing instance A:** GO; its real mock bank remains unavailable pending academic review.
- **Independent fresh install:** GO for required core API/Auth/Storage/app acceptance. Optional services were excluded due host resource limits; containers and volume are retained in stopped state.
- **Mock examination technical capacity:** GO for disposable synthetic 60/120/180 testing; no shared content was enabled.
- **Academic content readiness:** NO-GO until a real reviewer approves enough unique questions.
- **Production release:** NO-GO until compatible published security patches, post-patch verification, academic content readiness and Phase 11 production evidence pass.

Do not reset a database, touch instance B/default Supabase, enable an AI provider, or release/deploy as part of this checklist without separate authorization.
