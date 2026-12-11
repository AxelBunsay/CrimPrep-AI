# Database Security Verification Utility

## Scope and safe use

`scripts/security/verify-rls.mjs` performs read-only PostgreSQL catalog reads from two explicitly allowlisted local Docker targets: `instance-a` and the independent `replay`. It validates Docker context, exact container identity, Compose project, running state, and the expected published PostgreSQL port before connecting. It rejects unknown targets and remote URLs. Each read runs inside `REPEATABLE READ READ ONLY` and ends with `ROLLBACK`; it reads policy catalogs only, not application or private user rows.

Run from the repository using the approved Node runtime (ordinary machine PATH can still resolve the older Node installation):

```powershell
& "$env:LOCALAPPDATA\Programs\CrimPrepAI\node-v26.15.0\node.exe" scripts/security/verify-rls.mjs --compare --repeat 3
& "$env:LOCALAPPDATA\Programs\CrimPrepAI\node-v26.15.0\node.exe" scripts/security/verify-rls.mjs --target instance-a
```

The first command compares A to the fresh migration replay. A difference in any policy field, a missing/added policy, or an unstable repeated catalog returns a nonzero result. Do not use this utility as authorization to change policies.

## Canonical representation

The catalog includes every policy in `public` and `storage`, with schema, table, policy name, command, permissive/restrictive mode, roles, `USING`, and `WITH CHECK`. Roles and policy records are sorted using UTF-8 byte ordering (`C` ordering for the PostgreSQL extraction). A policy identity is the tuple `(schema, table, policy name)`; duplicate identities are rejected. Each exact field record is compact JSON with a fixed field order; the catalog serialization joins records with LF. SHA-256 is computed over the UTF-8 bytes of that serialization, and separately over each individual record. Expression text is kept exact. Text-only expression changes are flagged for human semantic review and never normalized away.

The utility also records the historical `pg_policies` row-to-JSON MD5 representation, with its search path and PostgreSQL version, solely for comparison to old evidence. The historical calculation is recorded in `PHASE12_10_DEPENDENCY_MODERNIZATION.md` as `md5(string_agg(row_to_json(p)::text, '' ORDER BY schemaname, tablename, policyname))` from `pg_policies` filtered to `public` and `storage`. That MD5 is not the canonical security verdict because PostgreSQL expression rendering can depend on session settings.

## Phase 13.4 result — 10 December 2026

Three repeated comparisons found **100 policies** in both A and the replay. Canonical SHA-256 was `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427` for both. All 100 individual policy digests and exact definitions matched; missing 0, added 0, modified 0, unstable reads 0. PostgreSQL was 17.12 and canonical extraction used `search_path=pg_catalog`.

The legacy query returned MD5 `7a5f5565b395730a551a8eb71d0353ed` on both databases. A retained historical value is `5a6a128ae481fb3678b473d707f46df7`. That historical value could not be reproduced from the available evidence. Controlled checks showed that changing PostgreSQL `search_path` changes the legacy deparser/JSON result and MD5 while exact canonical records remain equal. The historic 5a6 value's query/session provenance was not preserved, so the precise cause remains unresolved; current policy drift is not indicated. Preserve both historical/current values in records.

No RLS policy, grant, migration, or database object was changed. The full 48-entry migration ledger matched A and replay: SHA-256 `32a172a401061846b13e2be771ecfe80a097b9ad0a30cf3449a3b7110acf5bba`, versions `202612020001`–`202612100014`.

## Isolated database security assertions

On the disposable replay only, read-only SQL assertions passed for the active `ensure_rls` event trigger; postgres ownership, `SECURITY DEFINER`, and fixed `pg_catalog` search path of its function; function ACL `{postgres=X/postgres}` and effective `EXECUTE` denied to both `anon` and `authenticated`; RLS on exposed public tables; protected assessment answer tables with RLS and no client-role CRUD/policies; private `review-materials` bucket; and owner-scoped Storage policies with the required `USING`/`WITH CHECK` clauses. No roles were elevated, triggers disabled, policies weakened, or test data written by the assertions. The database-level tests do not replace authenticated cross-account browser tests.

## Regression coverage

`tests/unit/database-security-verifier.test.ts` tests deterministic hashes, role ordering, missing/added/modified policy detection, expression-difference reporting, legacy role-array representation, and duplicate identity rejection. All seven tests pass in the full Vitest suite.

## Phase 13.5 verifier target guard and current instance-A check — 11 December 2026

The verifier now resolves Docker's effective context/endpoint before target inspection, accepts only local TCP/npipe/unix endpoints, checks that `DOCKER_CONTEXT`/`DOCKER_HOST` overrides agree, rejects TLS override variables, removes override variables from subprocess environments, and pins all container operations to the same context. It checks the exact container name, ID shape, Compose project label, running state, and published PostgreSQL port, then executes `psql` by the inspected immutable container ID. Only `instance-a` and `replay` targets are allowed. Unknown target names are rejected before Docker access. Catalog validation rejects empty/unexpected policy sets, schemas outside `public`/`storage`, a changed count from 100, and any exact version-ledger difference. All SQL stays in repeatable-read read-only transaction/rollback.

Regression coverage is in `tests/unit/rls-target-guard.test.ts`: local/remote endpoint cases, context/host/TLS environment overrides, context pinning, wrong container/project/port, unauthorized CLI target, empty/out-of-scope catalog and stale ledger. One phase run initially reported 48 actual/48 expected but an ordering mismatch at index 12. Root cause was `localeCompare` with `numeric:true` applied to 12- and 14-digit migration identifiers; this was not database drift. Repository version sorting now matches PostgreSQL `ORDER BY version::text`; the test fixes that mixed-width regression.

Three stable, read-only instance-A passes now report 48 migrations (`202612020001`–`202612100014`), 100 policies (92 `public`, 8 `storage`), canonical policy SHA-256 `7985000bf5f02393066501288cb3fbaa5218e1b981db7b0ddab0862d99e92427`, and legacy MD5 `7a5f5565b395730a551a8eb71d0353ed`. Aggregate counts were 126 lessons, 608 mappings, 620 question candidates and seven attempts. No database policy, role/grant/function/trigger, migration or application record was altered. Prior A/replay exact-policy comparison from Phase 13.4 remains unchanged; this phase did not rerun a replay comparison.

The current procedure requires Node 26.15.0/npm 11.21.3. From repository root in PowerShell, dot-source `scripts/runtime/activate-node.ps1` first; it changes PATH only in that PowerShell process and fails closed if the executable versions/paths differ. See [Phase 13.5 report](./PHASE13_5_AI_DEPLOYMENT_READINESS.md) for exact test counts and database scope.
