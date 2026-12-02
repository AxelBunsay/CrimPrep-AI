# CrimPrep AI

AI-powered adaptive learning and board examination review platform for Philippine criminology learners.

**Tagline:** Learn. Adapt. Achieve.

## Phase 4 foundation

The repository currently contains the Next.js App Router foundation, Midnight Violet design tokens, optional Supabase browser/server utilities, a disabled-by-default AI provider interface, test configuration, and the project documentation structure. Authentication, dashboards, quiz generation, examinations, and live AI providers are intentionally not implemented in this phase.

Motion and Recharts are installed approved dependencies for upcoming phases and are not currently utilized. shadcn is retained as a development-only CLI dependency; its generated configuration and components remain in the application.

## Development

```bash
npm install
npm run dev
```

Build and validation:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

## Configuration

Copy `.env.example` to `.env.local` for local configuration. No credentials are required to build or view the initial landing page. Live Supabase and AI services remain disabled until separately configured and verified.

## Status language

- **Implemented:** present in the repository and callable through the application or tooling.
- **Proposed:** documented or designed but not yet implemented.
- **Tested:** covered by an authored executable check.
- **Verified:** independently confirmed through successful execution.
