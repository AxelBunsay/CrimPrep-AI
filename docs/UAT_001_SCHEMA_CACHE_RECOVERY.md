# UAT-001 PRC Coverage Schema-Cache Recovery

## Finding

The authenticated `/tos` request failed on the active-blueprint query:

| Field | Captured value |
| --- | --- |
| Query | `load_active_blueprint` |
| Relation | `public.exam_blueprints` |
| Operation | `select_one` |
| PostgREST code | `PGRST205` |
| Sanitized message | `Could not find the table 'public.exam_blueprints' in the schema cache` |

The table and queried columns exist in instance A's PostgreSQL catalog. The `public` schema is exposed through PostgREST. Authenticated reads are granted; anonymous reads remain denied. `PGRST205` proves that the API answering the failing request lacked a schema-cache entry for the relation; it is not an RLS denial or a malformed application query. The prior server's effective Supabase target could not be verified in place, so the evidence cannot distinguish a stale cache on A from that old process having inherited a different API target.

The active app process had been launched from a VS Code terminal with the system Node installation and inherited environment. Its Supabase target could not be attributed reliably from the running process. The previous TOS diagnostic also passed an object to `console.error`; Next's dev log rendered that record as `{}`, hiding the query details.

## Recovery and verification

Docker Desktop was started and the existing `crimprep-p11-20880fed9979` containers became healthy; no containers or volumes were recreated. The application was restarted with its URL and publishable key explicitly verified against instance A. PostgreSQL confirmed 48 migration rows, one active PRC blueprint, six subjects totaling 100%, 37 coverage areas, 74 competencies, 252 competency-to-lesson mappings, and 15/15 linked source references resolving.

After confirming the catalog records and API target, the only database action was the targeted, non-schema-changing PostgREST notification on instance A:

```sql
NOTIFY pgrst, 'reload schema';
```

PostgREST acknowledged the reload. An anonymous REST probe then returned the expected `42501` permission denial for `exam_blueprints` rather than `PGRST205`, confirming that the relation was in the cache while anonymous access remained blocked. A synthetic learner authenticated through the application and `/tos` rendered all six subject rows, six subject accordions, and 37 coverage-area entries. There was no unavailable-state message or browser page error. The synthetic Auth user was deleted and its absence verified. The refreshed-cache and explicit-target changes were applied before this final request, so the evidence verifies the corrected workflow but does not isolate which of those two corrections would alone have resolved the former process's error.

No migration, table, grant, RLS policy, curriculum record, or learner record was changed. External AI remains disabled.

Server diagnostics now use one sanitized warning string containing query, relation, operation, PostgREST code, and a bounded error message. Credentials, emails, UUIDs, URLs, and control characters are redacted. `console.warn` keeps this handled failure in the server log without promoting it to a development error overlay.

## Repeatable instance-A startup

Stop any existing app server on port 3000, then run this from the repository in PowerShell:

```powershell
& .\scripts\runtime\start-instance-a.ps1
```

The script activates the pinned project runtime, verifies the exact instance-A container names and host port mappings, confirms the local API key matches instance A without printing it, checks Auth health, requires AI to be disabled, and refuses to start if port 3000 is already occupied. It then launches Next bound to `127.0.0.1` with the verified Supabase URL and key explicitly set in the child environment.

## Acceptance scope and limitation

The authenticated page check used a disposable synthetic learner. The user's existing browser session was not inspected. The app's public registration action returned its generic failure state during synthetic-account setup, so the test account was provisioned with the authorized local Auth admin workflow and authenticated through the normal app login form. Account registration configuration remains outside this UAT-001 correction.
