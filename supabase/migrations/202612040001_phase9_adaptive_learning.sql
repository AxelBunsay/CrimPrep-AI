do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'generated_questions_id_owner_id_key') then
    alter table public.generated_questions add constraint generated_questions_id_owner_id_key unique (id, owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'assessment_attempt_questions_id_owner_id_key') then
    alter table public.assessment_attempt_questions add constraint assessment_attempt_questions_id_owner_id_key unique (id, owner_id);
  end if;
end;
$$;

create table if not exists public.learning_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  event_type text not null check (event_type in ('objective_answer','assessment_completed','mistake_reviewed','review_completed')),
  assessment_attempt_id uuid,
  attempt_question_id uuid,
  generated_question_id uuid,
  subject_key text,
  subject_label text,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  topic_key text,
  topic_label text,
  difficulty text check (difficulty in ('easy','intermediate','hard')),
  correct boolean,
  unique (owner_id, event_key),
  foreign key (assessment_attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  check (event_type <> 'objective_answer' or (attempt_question_id is not null and correct is not null)),
  check (attempt_question_id is null or assessment_attempt_id is not null),
  occurred_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (attempt_question_id, assessment_attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade
);

create table if not exists public.mastery_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  subject_key text not null,
  subject_label text not null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  topic_key text,
  topic_label text,
  status text not null check (status in ('insufficient','low','developing','proficient')),
  score numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  attempted_count integer not null default 0 check (attempted_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  repeated_mistake_count integer not null default 0 check (repeated_mistake_count >= 0),
  explanation text not null,
  evidence_from timestamptz,
  evidence_to timestamptz,
  calculated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, subject_key, topic_key, calculated_at)
);

create table if not exists public.difficulty_preferences (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  recommended_difficulty text not null default 'intermediate' check (recommended_difficulty in ('easy','intermediate','hard')),
  override_difficulty text check (override_difficulty in ('easy','intermediate','hard')),
  explanation text not null,
  sample_count integer not null default 0 check (sample_count >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.spaced_repetition_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_attempt_question_id uuid,
  subject_key text not null,
  subject_label text not null,
  topic_key text,
  topic_label text,
  interval_index integer not null default 0 check (interval_index between 0 and 4),
  due_at timestamptz not null,
  lapse_count integer not null default 0 check (lapse_count >= 0),
  completed_at timestamptz,
  last_outcome text check (last_outcome in ('again','hard','good')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  foreign key (source_attempt_question_id, owner_id) references public.assessment_attempt_questions(id, owner_id) on delete set null,
  unique (owner_id, source_attempt_question_id)
);

create table if not exists public.smart_review_recommendations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid,
  generated_question_id uuid,
  subject_key text,
  subject_label text,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  difficulty text not null check (difficulty in ('easy','intermediate','hard')),
  priority_score integer not null check (priority_score >= 0 and priority_score <= 100),
  reason text not null,
  status text not null default 'pending' check (status in ('pending','started','completed','dismissed')),
  recommended_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz,
  foreign key (review_session_id, owner_id) references public.review_sessions(id, owner_id) on delete cascade,
  foreign key (generated_question_id, owner_id) references public.generated_questions(id, owner_id) on delete set null,
  unique (owner_id, generated_question_id)
);

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references auth.users(id) on delete cascade,
  target_exam_date date,
  daily_minutes integer not null default 30 check (daily_minutes between 10 and 240),
  preferred_weekdays smallint[] not null default array[1,2,3,4,5]::smallint[],
  priority_subject_ids uuid[] not null default '{}'::uuid[],
  review_length_minutes integer not null default 20 check (review_length_minutes between 5 and 240),
  timezone text not null default 'UTC',
  updated_at timestamptz not null default timezone('utc', now()),
  constraint study_plan_weekdays_check check (
    cardinality(preferred_weekdays) between 1 and 7
    and preferred_weekdays <@ array[0,1,2,3,4,5,6]::smallint[]
  )
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'study_plans_id_owner_id_key') then
    alter table public.study_plans add constraint study_plans_id_owner_id_key unique (id, owner_id);
  end if;
end;
$$;

create table if not exists public.study_plan_days (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null,
  plan_date date not null,
  planned_minutes integer not null check (planned_minutes between 5 and 240),
  focus text not null,
  subject_ids uuid[] not null default '{}'::uuid[],
  status text not null default 'planned' check (status in ('planned','completed','rescheduled','skipped')),
  adjusted_by_user boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (plan_id, owner_id) references public.study_plans(id, owner_id) on delete cascade,
  unique (owner_id, plan_date)
);

create index learning_events_owner_occurred_idx on public.learning_events(owner_id, occurred_at desc);
create index learning_events_owner_subject_idx on public.learning_events(owner_id, subject_key, occurred_at desc);
create index mastery_owner_subject_idx on public.mastery_snapshots(owner_id, subject_key, calculated_at desc);
create index repetition_owner_due_idx on public.spaced_repetition_items(owner_id, due_at) where completed_at is null;
create index smart_review_owner_priority_idx on public.smart_review_recommendations(owner_id, priority_score desc, recommended_at desc);
create index study_plan_days_owner_date_idx on public.study_plan_days(owner_id, plan_date);

alter table public.learning_events enable row level security;
alter table public.mastery_snapshots enable row level security;
alter table public.difficulty_preferences enable row level security;
alter table public.spaced_repetition_items enable row level security;
alter table public.smart_review_recommendations enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_plan_days enable row level security;

revoke all on public.learning_events, public.mastery_snapshots, public.difficulty_preferences,
  public.spaced_repetition_items, public.smart_review_recommendations, public.study_plans,
  public.study_plan_days from public, anon, authenticated;

grant select on public.learning_events, public.mastery_snapshots, public.difficulty_preferences,
  public.spaced_repetition_items, public.smart_review_recommendations, public.study_plans,
  public.study_plan_days to authenticated;
grant insert, update, delete on public.difficulty_preferences, public.study_plans,
  public.study_plan_days to authenticated;

grant select, insert, update, delete on public.learning_events, public.mastery_snapshots,
  public.difficulty_preferences, public.spaced_repetition_items, public.smart_review_recommendations,
  public.study_plans, public.study_plan_days to service_role;

create policy "owners read learning events" on public.learning_events for select
  using (owner_id = (select auth.uid()));
create policy "owners read mastery" on public.mastery_snapshots for select
  using (owner_id = (select auth.uid()));
create policy "owners read and update difficulty" on public.difficulty_preferences for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners read repetition" on public.spaced_repetition_items for select
  using (owner_id = (select auth.uid()));
create policy "owners read smart review" on public.smart_review_recommendations for select
  using (owner_id = (select auth.uid()));
create policy "owners manage study plans" on public.study_plans for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage study plan days" on public.study_plan_days for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create or replace function public.record_phase9_objective_event(
  p_owner_id uuid,
  p_attempt_id uuid,
  p_attempt_question_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  question public.assessment_attempt_questions%rowtype;
  score public.assessment_objective_scores%rowtype;
  event_id uuid;
  question_difficulty text;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  select q.* into question
  from public.assessment_attempt_questions q
  where q.id = p_attempt_question_id
    and q.attempt_id = p_attempt_id
    and q.owner_id = p_owner_id
  for update;
  if question.id is null then
    return jsonb_build_object('ok', false, 'error', 'question_not_owned');
  end if;
  select s.* into score
  from public.assessment_objective_scores s
  where s.attempt_question_id = p_attempt_question_id
    and s.attempt_id = p_attempt_id
    and s.owner_id = p_owner_id
  for update;
  if score.attempt_question_id is null or not score.answered then
    return jsonb_build_object('ok', false, 'error', 'objective_event_requires_answer');
  end if;
  select g.difficulty into question_difficulty
  from public.generated_questions g
  where g.id = question.generated_question_id
    and g.owner_id = p_owner_id;
  insert into public.learning_events (
    owner_id, event_key, event_type, assessment_attempt_id, attempt_question_id,
    generated_question_id, subject_key, subject_label, blueprint_subject_id,
    topic_key, topic_label, difficulty, correct
  ) values (
    p_owner_id, 'objective:' || question.generated_question_id::text, 'objective_answer',
    p_attempt_id, p_attempt_question_id, question.generated_question_id,
    coalesce(question.blueprint_subject_id::text, 'custom:' || question.subject_label),
    question.subject_label, question.blueprint_subject_id,
    null, null, question_difficulty, score.is_correct
  )
  on conflict (owner_id, event_key) do nothing
  returning id into event_id;
  return jsonb_build_object('ok', true, 'duplicatePrevented', event_id is null,
    'eventId', event_id);
end;
$$;

revoke all on function public.record_phase9_objective_event(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_phase9_objective_event(uuid, uuid, uuid) to service_role;
