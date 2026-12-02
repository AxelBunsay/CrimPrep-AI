# Security

## Implemented controls

- `.env` and `.env.local` are ignored while `.env.example` contains placeholders only.
- Zod environment parsing is available.
- Supabase browser/server utilities keep privileged operations separate in principle.
- AI providers are disabled by default.

## Phase 5 controls

- Supabase credentials stay in environment variables.
- Browser and server clients use the publishable anon key, never a service-role key.
- Dashboard and profile mutations recheck the server-side authenticated user.
- Profile updates derive the row owner from `auth.uid()` and cannot replace `id`.
- Passwords are validated before Supabase calls.

## Required controls for later phases

- Enable RLS and owner predicates on every private table.
- Keep service-role keys out of browser code.
- Store uploaded documents in private Storage buckets.
- Treat uploads and AI output as untrusted data.
- Validate file type and size and scan or isolate processing where possible.
- Add prompt-injection instructions and source-grounding checks.
- Never present AI-generated explanations or answers as verified examination material.
