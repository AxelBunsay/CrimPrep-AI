alter table public.review_sessions
  add column if not exists review_strategy text;
update public.review_sessions
set review_strategy='mixed_review'
where review_strategy is null
  or review_strategy not in ('quick_quiz','subject_review','competency_review','cognitive_review','mistake_review','flashcard_review','mixed_review','timed_practice');
alter table public.review_sessions
  alter column review_strategy set default 'mixed_review',
  alter column review_strategy set not null;
alter table public.review_sessions
  drop constraint if exists review_sessions_review_strategy_check;
alter table public.review_sessions
  add constraint review_sessions_review_strategy_check
  check (review_strategy in ('quick_quiz','subject_review','competency_review','cognitive_review','mistake_review','flashcard_review','mixed_review','timed_practice'));

create table if not exists public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  subject_id uuid references public.subjects(id) on delete set null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  source_type text not null default 'manual'
    check (source_type in ('manual','lesson','smart_note')),
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now())
);

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  deck_id uuid not null references public.flashcard_decks(id) on delete cascade,
  front text not null check (char_length(front) between 1 and 5000),
  back text not null check (char_length(back) between 1 and 10000),
  source_type text not null default 'manual'
    check (source_type in ('manual','lesson','smart_note')),
  source_lesson_id uuid references public.learning_lessons(id) on delete set null,
  source_lesson_revision_id uuid references public.lesson_revisions(id) on delete set null,
  source_note_id uuid references public.smart_notes(id) on delete set null,
  source_note_revision_id uuid references public.smart_note_revisions(id) on delete set null,
  knowledge_check_index integer,
  interval_index integer not null default 0 check (interval_index between 0 and 4),
  due_at timestamptz not null default timezone('utc',now()),
  lapse_count integer not null default 0 check (lapse_count >= 0),
  last_outcome text check (last_outcome in ('again','hard','good','easy')),
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now()),
  unique(id,owner_id),
  unique(owner_id,deck_id,front,back)
);

alter table public.flashcards
  add column if not exists knowledge_check_index integer,
  add column if not exists source_lesson_revision_id uuid references public.lesson_revisions(id) on delete set null,
  add column if not exists source_note_revision_id uuid references public.smart_note_revisions(id) on delete set null;

create table if not exists public.flashcard_review_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  deck_id uuid not null references public.flashcard_decks(id) on delete cascade,
  outcome text not null check (outcome in ('again','hard','good','easy')),
  interval_index integer not null check (interval_index between 0 and 4),
  due_at timestamptz not null,
  reviewed_at timestamptz not null default timezone('utc',now()),
  foreign key(card_id,owner_id) references public.flashcards(id,owner_id) on delete cascade
);

alter table public.flashcard_decks enable row level security;
alter table public.flashcards enable row level security;
alter table public.flashcard_review_history enable row level security;

revoke all on table public.flashcard_decks,public.flashcards,public.flashcard_review_history
  from public,anon;
grant select,insert,update,delete on table public.flashcard_decks,public.flashcards,public.flashcard_review_history
  to authenticated;

grant select,insert,update,delete on table public.review_sessions to service_role;
grant select,insert,update,delete on table public.ai_generation_jobs,public.generated_questions,public.generated_question_answers to service_role;
grant select on table public.bloom_cognitive_levels,public.pqf_domains,public.competency_pqf_mappings to service_role;

drop policy if exists "owner flashcard decks" on public.flashcard_decks;
create policy "owner flashcard decks" on public.flashcard_decks for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "owner flashcards" on public.flashcards;
create policy "owner flashcards" on public.flashcards for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "owner flashcard history" on public.flashcard_review_history;
create policy "owner flashcard history" on public.flashcard_review_history for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

create index if not exists flashcard_decks_owner_idx on public.flashcard_decks(owner_id,updated_at desc);
create index if not exists flashcards_deck_due_idx on public.flashcards(deck_id,due_at,updated_at);
create index if not exists flashcard_history_owner_reviewed_idx on public.flashcard_review_history(owner_id,reviewed_at desc);

grant select,insert,update,delete on table
  public.review_session_lesson_sources,
  public.review_session_smart_note_sources
  to service_role;

