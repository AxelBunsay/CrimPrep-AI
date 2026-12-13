# Final Restoration Verification and Local Cutover

**Checkpoint:** 12 December 2026  
**Branch:** `development`  
**Result:** GO for local use on the restored recovery stack, with the limitations below. The original Instance A remains stopped and preserved.

## Scope and baseline

The application was conditionally switched to the separately restored database at `http://127.0.0.1:58090` only after backup, restoration, logical data, security, and RLS checks passed. PostgreSQL remains on the verified local restore project at `127.0.0.1:58091` through its pooler. The application binds to `127.0.0.1:3000`. Replacement credentials are read from the ACL-restricted provisioning directory and `.env.local`; their values are not recorded here. `.env.local` remains ignored by Git. A DPAPI-encrypted copy of its pre-cutover contents is held outside the repository in the protected local recovery directory.

The configured runtime is Node.js `26.15.0` and npm `11.21.3`. The startup procedure validates the exact restored Supabase project/container identities, healthy services, loopback port bindings, project network, secret parity, AI-off settings, and that original Instance A is still stopped before launching Next.js. The working branch remains `development`; no commits, pushes, merges, or deployments were made.

## Backup and reproducible logical comparison

The encrypted PostgreSQL archive, encrypted Storage archive, and manifest were integrity-checked before restoration. SHA-256 values are retained in the protected recovery evidence; this report intentionally does not duplicate archive identifiers or credentials. The December 6 encrypted backup remains separately preserved.

Verified SHA-256 values: PostgreSQL archive `d3bcfa892502755c156580cd1f7a7e8690e1195aff8066016fbd9aafba4f4ce3`; Storage archive `984ad44a94855407b7e7988c2c3b8d2b3074eaf8a75eca74cf10b615b573c9ab`; manifest `e485aa9089a10ad064a5185bd62bcaf168e1da109c0427922890081082d42a07`.

The comparison reference was restored from the same decrypted archive into an isolated PostgreSQL-only container using the original PostgreSQL 17.12.0.006 image. It had `--network none`, no published ports, and `default_transaction_read_only=on`. The restored application database was compared to this isolated reference using [`scripts/security/fingerprint-restored-data.sql`](../scripts/security/fingerprint-restored-data.sql). For every table in `public`, `auth`, and `storage`, the script orders each row's JSON representation, joins it with line separators, hashes the UTF-8 serialization with SHA-256, and reports only the relation, row count, and digest. It runs in a repeatable-read, read-only transaction and rolls back. This is a newly defined, reproducible fingerprint procedure; it is not represented as a reproduction of any unavailable historical hash methodology.

All application and curriculum tables matched. Question-bank versions, learner-owned rows, assessment history, account identities, Storage buckets and object metadata matched. Every one of the four Storage object byte checksums also matched. Schema-only `pg_dump` output matched after normalizing only its randomly generated `\\restrict` and `\\unrestrict` guard lines; normalized digest: `daa3d25f11db51a9b39a4fd9324f275d328ca3c08a2a4f3d2cc5b89cad285a41`.

The only logical differences were intentional authentication cleanup performed on the restored copy to force reauthentication:

| Relation | Backup reference | Restored copy | Explanation |
|---|---:|---:|---|
| `auth.sessions` | 2 | 0 | Existing sessions revoked |
| `auth.refresh_tokens` | 5 | 0 | Existing refresh tokens revoked |
| `auth.mfa_amr_claims` | 2 | 0 | Session-bound MFA claims removed by cascade |
| `auth.audit_log_entries` | 1,061 | 1,095 | 34 recorded synthetic local test events; each was identified by event ID as `example.invalid` signup, login, recovery, or deletion activity |

No unexplained logical differences remained. Original account identity and password-hash rows were preserved. Application acceptance created only synthetic accounts and notes; the exact interrupted-run accounts and owner-scoped note were removed and cleanup was verified. Final inventory returned to one pre-existing user and identity, with zero remaining `phase136` synthetic users or notes.

## Database and security acceptance

Read-only verification confirms:

| Check | Verified result |
|---|---:|
| Migration versions | 48; first `202612020001`, last `202612100014` |
| RLS policy definitions | 100, individually compared |
| Lessons | 126 |
| Lesson knowledge-check mappings | 608 |
| Question-quality candidates | 620 |
| Existing assessment attempts | 7 |
| Active blueprint | 1 |
| Active blueprint subjects | 6, weights total 100% |
| Coverage areas | 37 |
| Competencies | 74 |
| Competency-to-lesson mappings | 252 |
| Linked blueprint sources | 15 |
| Storage objects | 4 |

The canonical RLS utility passed three repeatable read-only comparisons with no unstable reads. It verified all 48 migration versions and all 100 definitions; canonical SHA-256: `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`. Existing grants, role ownership, functions, triggers, policies, and schema matched the backup reference. Catalog comparison recorded 3,686 grants, 3,495 functions, 38 noninternal triggers, and 7 event triggers. The known historical MD5 discrepancy remains documented; no historical value was substituted and no policy was changed.

Replacement API credentials and database passwords are independent of the exposed values. The old API keys were rejected (HTTP 401); a JWT signed using the old signing material was rejected (HTTP 403); an obsolete refresh attempt was rejected (HTTP 400). The old database password was rejected for the tested database roles through the project's SCRAM path. Replacement credentials succeeded. All copied sessions and refresh tokens were removed, so existing users must authenticate again. Storage owner access succeeded; anonymous and cross-account access were denied. Academic publication controls and RLS policies were preserved. `AI_ENABLED=false`, external requests remain disabled, and no live AI/provider request was made.

All restored service ports are loopback-only. The independent reference has no network or published port. During acceptance, application/API/Auth/Storage traffic used local endpoints; no external AI or other intentional external request was made. This is observed-traffic evidence, not a packet-capture guarantee that the Docker bridge is unable to egress.

## Application cutover and defects corrected

The application environment now points consistently at the restored API. The secured startup procedure launches it at `http://127.0.0.1:3000`. Two controlled stop/start cycles were completed; after each restart, an authenticated browser run loaded PRC Coverage successfully and verified the six subject rows and coverage content without a schema-cache reload or unavailable state.

The authenticated recovery test exposed a real host mismatch: the recovery callback issued cookies for `127.0.0.1`, while the redirect to the protected password-update route normalized to `localhost`, so the protected route received no session. The callback now uses the configured site origin for redirects and explicitly attaches refreshed session cookies to the redirect response. It also restricts the post-callback destination to `/dashboard` or `/update-password`, and marks callback responses `no-store` with `no-referrer`. The synthetic registration → local recovery email → password update → fresh login browser test now passes.

The Next.js development badge portal was intercepting real pointer clicks on the tablet/mobile sidebar. `devIndicators: false` hides the idle badge while Next.js compile/runtime diagnostics remain active. Incoming-request logging ignores `/auth/callback` so one-time authorization codes are not written to the development terminal. No API or security diagnostics log credential values.

## UAT results

| UAT | Result | Evidence |
|---|---|---|
| UAT-001 PRC Coverage | **PASS** | Authenticated browser displayed 6 subjects, 100% total weight, 37 coverage areas, 74 competencies, linked learning coverage, and 15 sources. Refresh, navigation away/return, and both controlled app restarts remained successful. |
| UAT-002 Desktop navbar | **PASS** | Desktop workspace navbar/duplicate account and top Logout are absent. |
| UAT-003 Profile navigation | **PASS** | Whole avatar/name/email profile links directly to `/settings`; no menu or chevron; accessible and usable when collapsed and on mobile. |
| UAT-004 Main navigation | **PASS** | Account Settings is absent from the module navigation. |
| UAT-005 Logout | **PASS** | The only Logout button is in the final Session section of Account Settings; sign-out returns to login and a protected dashboard request redirects to login. |
| UAT-006 Registration/recovery | **PASS WITH CONFIGURATION NOTE** | Synthetic signup and password recovery/reset/relogin passed. Local Auth has email auto-confirm enabled, so a confirmation-email step is not configured or sent. |
| Review Studio TOS integration | **PASS** | The authenticated PRC TOS mode is enabled and renders from the active blueprint. |
| Private Smart Notes | **PASS** | An owner-created private note appeared for its owner and was absent to another authenticated synthetic learner; test data was removed. |
| Responsive/accessibility | **PASS** | Actual pointer navigation at desktop, 768×1024 tablet, and 390×844 mobile; collapsed profile link; mobile focus containment, Escape dismissal, focus restoration, navigation close, and no horizontal overflow. |
| Browser/runtime errors | **PASS** | Final authenticated test recorded no page or console errors; the development badge button was absent. |

Private Storage authorization is also supported by the previously completed restoration acceptance: synthetic owner upload/read passed and anonymous/cross-account reads were denied. That direct Storage test was not repeated during this final UI closure.

## Regression results

- Vitest: **297 passed / 297**, compared with the 296-test baseline.
- Playwright: **9 passed / 9** in the final combined public/authenticated run (7 public/auth-route/responsive checks and 2 restored-stack authenticated checks).
- TypeScript: passed.
- ESLint: 0 errors; 4 pre-existing warnings remain in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`.
- Production build: passed; 31 routes generated.
- RLS verification: 3 stable read-only runs; 48 migrations and 100 policies.
- Git whitespace/diff check: passed. `.env.local` remains ignored; no credentials were added to Git.

## Safe rollback and limits

If the local application becomes unhealthy, stop only the known Next.js process serving port 3000 and leave the restored Supabase stack and protected configuration intact for diagnosis. Do not restore the pre-cutover `.env.local` snapshot: it points at the compromised, stopped Instance A. Do not start Instance A or use its old credentials. If the replacement cannot be trusted, keep the application stopped while preserving the encrypted backups and restored volumes; a database rollback to the compromised environment is not authorized.

The authenticated local cutover is accepted. Email confirmation cannot be tested because auto-confirm is enabled. The Docker bridge still has potential network egress; no packet capture or egress-deny policy was introduced. Existing academic-content readiness and production release gates remain separate: this cutover does not add reviewed questions, approve content, activate AI, or authorize deployment.

**Final verdict:** local restored-stack integrity and technical application acceptance **GO**. Academic readiness **NO-GO pending human review/content**. External AI activation **NO-GO**. Production deployment **NO-GO** pending its existing security, academic, recovery, and operator release gates. No commit was made; review the working tree and inherited changes before any future commit.

## Final cleanup and working-tree inventory

The local Mailpit mailbox contained exactly 14 messages, all addressed exclusively to synthetic `phase136-recovery-…@example.test` recipients. Those exact message IDs were deleted through Mailpit's per-ID delete API; post-cleanup verification found zero synthetic recovery messages and zero remaining mailbox messages. No Auth users, private notes, or other mailbox messages remain from this test run.

The current working tree includes carried-forward Phase 13.6/UAT work as well as this restoration closure. Tracked modifications: `AGENTS.md`, `docs/DEVELOPMENT_ROADMAP.md`, `next-env.d.ts`, `next.config.ts`, `scripts/security/rls-target-guard.mjs`, `scripts/security/verify-rls.mjs`, `src/app/(dashboard)/settings/page.tsx`, `src/app/(dashboard)/tos/page.tsx`, `src/app/auth/callback/route.ts`, `src/components/dashboard/logout-button.tsx`, `src/components/layout/app-shell.tsx`, `src/components/review/review-studio-form.tsx`, `src/lib/tos/overview.ts`, `tests/integration/e2e/tos.spec.ts`, and `tests/unit/rls-target-guard.test.ts`.

Untracked files: `.vscode/` (pre-existing local IDE settings, untouched), `docs/FINAL_RESTORATION_VERIFICATION.md`, `docs/UAT_001_SCHEMA_CACHE_RECOVERY.md`, `scripts/runtime/inspect-instance-a-safe.ps1`, `scripts/runtime/start-instance-a.ps1`, `scripts/security/fingerprint-restored-data.sql`, `tests/e2e/phase13-6-restored-uat.spec.ts`, `tests/unit/app-shell-navigation.test.ts`, and `tests/unit/tos-overview-errors.test.ts`. `.env.local` and recovery provisioning/backup files remain outside Git or ignored; no credentials were staged. No commit was created.