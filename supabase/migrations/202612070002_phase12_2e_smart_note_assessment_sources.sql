create table if not exists public.review_session_smart_note_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  note_id uuid not null references public.smart_notes(id) on delete restrict,
  revision_id uuid references public.smart_note_revisions(id) on delete restrict,
  source_snapshot jsonb not null,
  created_at timestamptz not null default timezone('utc',now()),
  unique(owner_id,review_session_id,note_id,revision_id)
);

alter table public.review_session_smart_note_sources enable row level security;
revoke all on table public.review_session_smart_note_sources from public,anon;
grant select,insert,update,delete on table public.review_session_smart_note_sources to authenticated;

create policy "owner smart note assessment sources"
  on public.review_session_smart_note_sources for all
  using ((select auth.uid())=owner_id)
  with check ((select auth.uid())=owner_id);
