create table if not exists public.review_session_lesson_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  revision_id uuid not null references public.lesson_revisions(id) on delete restrict,
  source_snapshot jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (review_session_id, lesson_id, revision_id)
);

alter table public.review_session_lesson_sources enable row level security;
revoke all on table public.review_session_lesson_sources from public, anon, authenticated;
grant select, insert, update, delete on table public.review_session_lesson_sources to authenticated;

create policy "owner review lesson sources"
  on public.review_session_lesson_sources for all
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

insert into public.learning_modules (coverage_area_id, slug, title, summary, sort_order, status)
select c.id,
       c.slug || '-chapter-' || chapter_number,
       chapter.title,
       chapter.summary,
       chapter.chapter_number + 1,
       'published'
from public.learning_coverage_areas c
cross join (
  values
    (2::smallint, 'Foundations and Historical Development'::text, 'Conceptual foundations, historical context, and the development of responsible practice.'::text),
    (3::smallint, 'Application and Professional Reasoning'::text, 'Applied distinctions, safeguards, and non-graphic case analysis.'::text),
    (4::smallint, 'Examination Review and Integration'::text, 'Synthesis, board-review priorities, misconceptions, and concept integration.'::text)
) as chapter(chapter_number,title,summary)
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws')
on conflict (coverage_area_id, slug) do update
set title=excluded.title, summary=excluded.summary, status=excluded.status, updated_at=timezone('utc',now());
