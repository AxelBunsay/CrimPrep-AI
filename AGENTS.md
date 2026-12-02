# CrimPrep AI Agent Rules

- Work only on the `development` branch. Never create branches, modify `main`, commit, push, merge, deploy, or run destructive Git operations.
- Preserve README.md, .gitignore, .qodo, Git history, and unrelated files.
- Use Next.js App Router, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide, Motion, Recharts, Zod, Supabase, Vitest, and Playwright.
- Keep the application as a modular full-stack monolith. Avoid unnecessary frameworks and services.
- Keep credentials in environment variables. Never commit secrets. Keep privileged operations server-only.
- Live AI integrations remain disabled until provider terms, credentials, quotas, and performance are verified. Never default to paid models.
- Implement owner-based RLS for private user data and private storage for review materials.
- Validate external and AI-generated inputs. Do not fabricate citations, analytics, or verified exam answers.
- Do not implement Phase 5 features unless explicitly approved.
- Before finishing, run lint, typecheck, unit tests, production build, Playwright smoke tests, and Git diff/status checks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
