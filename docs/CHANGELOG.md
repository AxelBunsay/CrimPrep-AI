# Changelog

## Phase 4 - Project Foundation

- Proposed and documented the CrimPrep AI system architecture and module set.
- Initialized Next.js App Router with strict TypeScript and Tailwind CSS.
- Configured shadcn/ui and Lucide React.
- Established Midnight Violet design tokens and the initial branded landing page.
- Added optional Supabase browser/server utilities and placeholder environment validation.
- Added provider-independent disabled-by-default AI interfaces.
- Added Vitest and Playwright configuration and initial smoke tests.
- Preserved existing README, .gitignore, .qodo, Git metadata, and the development branch.

## Phase 5 - Authentication Foundation

- Added server-validated registration, login, logout, recovery, and password update flows.
- Added Next 16 Proxy session refresh and optimistic auth route protection.
- Added protected dashboard and supported profile editing.
- Added owner-linked profiles migration with RLS and a secure auth-user trigger.
- Added auth validation, migration policy, and browser smoke tests.
- Left live database/auth behavior unverified until Supabase credentials are configured.

## Phase 6 - Review Workspace Foundation

- Added owner-isolated subjects, topics, materials, sections, chunks, review sessions, and review sources.
- Added private PDF/text material handling and owner-path Storage policies.
- Added `/subjects`, `/library`, and `/review` server-protected routes.
- Added draft review configuration, page-range validation, editing/resume/deletion controls, material editing, private PDF processing, and truthful AI-unavailable messaging.

## Phase 7 - AI Intelligence Engine Foundation

- Added server-only provider configuration and a Groq-compatible adapter.
- Added Zod-validated generated objective and essay schemas.
- Added bounded source retrieval, duplicate removal, exact source-reference checks, generation status, quota reservation, cache, and usage records.
- Added protected answer-key storage with no authenticated direct `SELECT` grant.
- Added Review Studio format cards, live configuration summary, Generate Review action, and confirmation route.
- Kept all providers disabled by default and added mocked-only automated coverage.

## Phase 5 - Dashboard UI Refinement

- Added a reusable authenticated application shell with desktop sidebar and mobile navigation.
- Redesigned the dashboard with an asymmetrical Midnight Violet Bento Grid.
- Added truthful empty states for metrics, subject performance, study activity, and upcoming review.
- Moved profile editing to a protected `/settings` route.
- Improved auth shell and loading/error presentation.
- Added responsive landing/auth route viewport coverage.

## Phase 4 - Final Corrections

- Added explicit ignores for Playwright-generated reports and caches.
- Removed unused Next.js starter SVG assets.
- Removed the unused Geist font and retained Plus Jakarta Sans as the application font.
- Moved the shadcn CLI from runtime dependencies to development dependencies while preserving components.json and generated components.
- Added `.gitkeep` markers to intentionally empty architecture directories.
- Documented that Motion and Recharts are installed but not yet utilized.
