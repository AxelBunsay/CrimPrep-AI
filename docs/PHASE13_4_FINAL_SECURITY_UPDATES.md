# Phase 13.4 — Final Security Updates and RLS Reconciliation

**Date:** 10 December 2026 (Asia/Manila)  
**Branch/baseline:** `development` / `6af35fa` (`docs(phase-13.3): complete academic content audit and question-bank readiness assessment`)  
**Database target:** instance A only (`supabase_db_crimprep-p11-20880fed9979`, PostgreSQL `127.0.0.1:56002`); isolated comparison target `supabase_db_crimprep-p1211-b8e1` (`127.0.0.1:57022`).

## Outcome

**Local security verification: GO with recorded limitations. Production release: NO-GO.** Runtime security updates were verified and the per-user Node runtime was installed without administrator or system PATH changes. Dependency manifests and lockfile were preserved. Current A/replay RLS definitions match exactly at the policy-record level. The historical legacy MD5 mismatch is not fully attributable because the original `5a6…` query/session provenance is missing. Production remains blocked by the Next.js security release scheduled for 15 December, the EOL ESLint 9 line and plugin compatibility constraints, genuine academic review/content readiness, and inherited release gates.

## Recovered state and runtime

The repository was on the existing `development` branch at the Phase 13.3 commit above. The only pre-existing unrelated untracked path was `.vscode/`; it was left untouched. The runtime discrepancy came from PATH resolution: PowerShell's normal machine-level resolution selects Node `26.9.0` and npm `11.19.1`, while a separate execution had a task-scoped PATH pointing at a different runtime. `.vscode/settings.json` only sets a Python terminal environment file; it does not configure Node. The repository has no `.nvmrc`, `.node-version`, or CI runtime pin explaining that discrepancy.

Verified official Node.js `26.15.0` (LTS security release dated 9 December) was installed under the current user's local programs directory. The downloaded Windows x64 archive SHA-256 matched the official value and `node.exe` Authenticode signature was valid. Effective verification/app runtime: Node `v26.15.0`, npm `11.21.3`; the app on `127.0.0.1:3000` returned HTTP 200 under that runtime. No other runtimes were removed and no system-wide PATH was edited. The project still declares `node >=26.14.0 <27` and `npm >=11.21.3 <12`.

## Security advisories and supply chain

| Component | Finding at 10 Dec 2026 | Result |
|---|---|---|
| Node.js | Official `v26.15.0` security release addresses four High, multiple Medium, and one Low CVE, including CVE-2026-143941/942/943/948 and CVE-2026-123873. | Applied and runtime verified. |
| Next.js | Official notice schedules 8 High, 1 Medium, and 1 Low Next.js issues for 15 Dec; the patch is expected on the 16.5.x line. | Not yet published as of this report; production gate. Current `16.5.0` is not represented as containing those future fixes. |
| React Server Components | GHSA-xqc2-xf4c-x3h3 / CVE-2026-126187 patches React 19.3.1; app direct React and React DOM are `19.3.1`. | Direct dependencies are at the patched version. Continue to install the official Next.js coordinated patch when released. |
| Supabase JS/SSR | Installed `@supabase/supabase-js 2.120.0`, `@supabase/ssr 0.12.7`; current GitHub advisory review found no published Supabase JS advisory. Official Storage advisories affect releases through 1.89.9 or earlier; local A and replay Storage image is 1.103.0. | No package/image change needed; A was not modified. Supabase changelog reviewed; no applicable breaking SDK change was identified. |
| npm dependencies | `npm audit` and production-only audit each report 0 vulnerabilities. | Pass. |
| Registry integrity | `npm audit signatures` verified 683 package signatures and 212 attestations. | Pass. |
| Python/local OCR | No Python dependency manifest was found for the app; OCR uses Tesseract.js/WASM. `pip-audit` in the ignored local `.venv` reported no known vulnerabilities in its Python environment. | No tracked dependency changes. |
| Secret exposure scan | Repository text scan for common private-key, cloud key, GitHub token, Supabase secret, and OpenAI key patterns returned no matches. Ignored local secrets were not printed or added to Git. | Pass for the scanned patterns; this is not a guarantee against every possible secret format. |
| ESLint | Locked ESLint `9.39.5` is EOL since 6 Aug 2026. ESLint 10 is current, but locked Next ESLint transitive plugins have peer ranges ending at ESLint 9; trial installation produced invalid peer compatibility. | Preserved compatible ESLint 9 stack; no force upgrade. Tooling modernization is outstanding. |

`npm ci --ignore-scripts --no-audit --prefer-offline` completed from the repository lockfile (677 packages). Package manifest and lockfile are unchanged from HEAD. The trial ESLint 10 update was reverted by restoring the original tracked files before completing the clean locked installation; no dependency version change persisted.

## RLS reconciliation

The read-only verifier ran three repeat reads against A and the isolated full migration replay. The canonical SHA-256 was `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427` on both. All 100 individual policy definitions matched across schema/table/name, command, roles, permissive mode, `USING`, and `WITH CHECK`; 0 missing, added, modified, or unstable. The migration ledger matched all 48 repository versions, digest `32a172a401061846b13e2be771ecfe80a097b9ad0a30cf3449a3b7110acf5bba`.

The old MD5 `5a6a128ae481fb3678b473d707f46df7` is retained unchanged in historical docs. The reproducible current legacy query yields `7a5f5565b395730a551a8eb71d0353ed` on both targets. Controlled `search_path` changes alter PostgreSQL's legacy expression rendering and MD5, while the canonical field serialization remains stable. This demonstrates a serialization/session-setting sensitivity but cannot prove which historical setting produced `5a6…`; the old query session/provenance was not retained. No policy changes were made. Full procedures and output definitions are in [Database Security Verification](./DATABASE_SECURITY_VERIFICATION.md).

## Database preservation and security assertions

Final repeatable-read, read-only instance-A inventory: 48 migrations (`202612020001`–`202612100014`), 100 policies, 126 lessons, 608 knowledge-check mappings, 620 question-quality candidates, and 7 assessment attempts. No application record, migration, function, trigger, grant, or policy was changed. Existing per-table content fingerprints retained from the last full SHA-256 snapshot remain: lessons `6d60c586b1a77df67397567add9f20d6aba3d2bcba7161f29f4e72f527f9c27e`; mappings `d5e59c241c014b60079576cdac6f272bc57e36e96a857c8019bd1e1b13628eea`; candidates `d5b2bb954abfb123e95557fd75cd560a82cf76c2e8078147ff4d089a047a9685`. The final count-only snapshot matched these inventories; no new content dump was produced.

Isolated replay assertions passed for RLS enablement, `ensure_rls` event trigger and owner/definer/fixed search path, protected answer-key tables, client-role privileges, private Smart Notes Storage and owner-scoped Storage policies. Assertions ran in read-only transactions and rolled back. Academic reviewer authorization/publication controls remain intact: no reviewer assignment, approval, or publication was introduced.

## Regression and measurements

- Vitest: **258 passed / 258** (34 files; 251-test prior baseline plus 7 verifier cases).
- TypeScript: passed.
- ESLint: passed with 0 errors and 4 existing warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`; no lint rules or warning sources were changed.
- Production build: passed on Next.js 16.5.0; Turbopack compile 9.0 s, TypeScript phase 21.2 s, 31/31 pages generated in 0.959 s. The earlier Phase 12.10 20.06 s wall-time measure is not methodologically comparable to these build phase timings.
- Public Playwright: 7 passed; 18 gated tests skipped because the required local authenticated configuration was not available to the permitted test flow.
- Authenticated browser run: not repeated. The attempt to obtain a disposable stack test key for its gated test was blocked by execution policy; no credentials were used and no account/data was created. Prior Phase 12.11A/12.13.2 authenticated evidence is reused only where unchanged. See security note below.
- AI: `AI_ENABLED=false`; external provider remains disabled.

## Temporary stack and security note

The four disposable b8e1 API/Auth/Storage/Kong containers started for this verification were stopped and left intact; no container or volume was deleted. The b8e1 database was left running as it was already active when this continuation resumed. Instance A and its containers were not restarted or modified.

During a blocked test-key redaction attempt, a disposable local b8e1 test credential appeared in tool output. It was not put in the repository, used by the app/test, or used against instance A. Before any future authenticated use of this disposable stack, reissue/rematerialize its test keys through the normal local configuration workflow. No attempt was made to bypass the execution block or alter key configuration.

## Files and verdict

This phase adds the allowlisted RLS verifier, canonical serializer/declarations, and seven unit tests, plus updates the Phase 13.4 report, security procedure, roadmap, release checklist, and final acceptance report. `.vscode/settings.json`, package manifests, lockfile, migrations, and database contents are unchanged.

- **Local security verification:** GO for continued local development, with historical MD5 provenance and EOL ESLint tooling recorded as limitations.
- **Production release:** NO-GO pending the published 15 December Next.js patch and full post-patch verification, a supported ESLint plugin/toolchain combination, genuine academic question review and all inherited production gates.

No branch, commit, push, merge, deployment, migration, or database mutation was made.

## Official references

- [Node.js 26.15.0 release](https://nodejs.org/en/blog/release/v26.15.0)
- [Node.js December 2026 security releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
- [Next.js December 2026 advance notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026)
- [React Server Components advisory GHSA-xqc2-xf4c-x3h3](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3)
- [Supabase security guidance](https://supabase.com/docs/guides/security/product-security)
- [ESLint version support](https://eslint.org/version-support/)
