# API Contract

Phase 4 proposes route and action contracts but implements no live API workflows.

## Future standards

- Prefer server actions for forms and route handlers for explicit API operations.
- Validate request bodies with Zod before authorization or side effects.
- Return typed success and error responses without leaking implementation or credential details.
- Require authenticated ownership for private resources.
- Rate-limit AI and document-processing operations.
- Stream AI responses only through server endpoints.
- No endpoint may expose service-role credentials or fabricate verification status.
