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

## Phase 7 generation contract

The `generateReview` server action accepts the existing validated review configuration, verifies all selected owners, retrieves bounded extracted chunks and personal notes, persists a generation job, reserves quota, and returns typed success or failure state. Provider output must satisfy `generatedReviewSchema`, exact configured objective/essay counts, and selected source-chunk references.

AI providers remain disabled unless `AI_ENABLED=true`, a safe model/provider configuration is present, and the provider has passed manual setup verification.
