# CrimPrep AI

AI-powered adaptive learning and board examination review platform for Philippine criminology learners.

**Tagline:** Learn. Adapt. Achieve.

## Phase 4 foundation

The repository currently contains the Next.js App Router foundation, Midnight Violet design tokens, Supabase browser/server utilities, registration and login routes, password recovery, a protected dashboard foundation, a profiles migration, and a disabled-by-default AI provider interface. Live Supabase registration, login, and RLS behavior require project credentials and migration execution outside this repository.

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

Copy `.env.example` to `.env.local` for local configuration. No credentials are required to build or view the public landing page. Configure the Supabase URL and publishable anon key, apply the profiles migration, and configure Auth redirect URLs before testing real accounts. Live AI services remain disabled.

## Status language

- **Implemented:** present in the repository and callable through the application or tooling.
- **Proposed:** documented or designed but not yet implemented.
- **Tested:** covered by an authored executable check.
- **Verified:** independently confirmed through successful execution.
