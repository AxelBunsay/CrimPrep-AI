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

## Phase 4 - Final Corrections

- Added explicit ignores for Playwright-generated reports and caches.
- Removed unused Next.js starter SVG assets.
- Removed the unused Geist font and retained Plus Jakarta Sans as the application font.
- Moved the shadcn CLI from runtime dependencies to development dependencies while preserving components.json and generated components.
- Added `.gitkeep` markers to intentionally empty architecture directories.
- Documented that Motion and Recharts are installed but not yet utilized.
