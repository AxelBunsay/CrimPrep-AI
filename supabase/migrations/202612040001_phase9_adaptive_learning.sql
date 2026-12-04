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
  foreign key (source_attempt_question_id, owner_id)
    references public.assessment_attempt_questions(id, owner_id)
    on delete set null (source_attempt_question_id),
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
  foreign key (generated_question_id, owner_id)
    references public.generated_questions(id, owner_id)
    on delete set null (generated_question_id),
  unique (owner_id, generated_question_id)
);

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  target_exam_date date,
  daily_minutes integer not null default 30 check (daily_minutes between 10 and 240),
  preferred_weekdays smallint[] not null default array[1,2,3,4,5]::smallint[],
  priority_subject_ids uuid[] not null default '{}'::uuid[],
  review_length_minutes integer not null default 20 check (review_length_minutes between 5 and 240),
  timezone text not null default 'UTC',
  updated_at timestamptz not null default timezone('utc', now()),
  constraint study_plan_timezone_check check (
    timezone ~ '^[A-Za-z]+(?:[_-][A-Za-z]+)*(?:/[A-Za-z0-9_+-]+)*$'
  ),
  constraint study_plan_target_date_check check (
    target_exam_date is null or target_exam_date >= current_date
  ),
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

create or replace function public.validate_phase9_study_plan_day()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.owner_id is null or new.plan_id is null then
    raise exception 'invalid_study_plan_day';
  end if;
  if new.planned_minutes not between 5 and 240 then
    raise exception 'invalid_study_plan_day';
  end if;
  if btrim(coalesce(new.focus, '')) = '' or length(new.focus) > 200 then
    raise exception 'invalid_study_plan_day';
  end if;
  if not exists (
    select 1
    from public.study_plans sp
    where sp.id = new.plan_id
      and sp.owner_id = new.owner_id
  ) then
    raise exception 'study_plan_not_owned';
  end if;
  if exists (
    select 1
    from unnest(coalesce(new.subject_ids, '{}'::uuid[])) subject_id
    where not exists (
      select 1
      from public.subjects s
      where s.id = subject_id
        and s.owner_id = new.owner_id
    )
  ) then
    raise exception 'subject_not_owned';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_phase9_study_plan_day_trigger on public.study_plan_days;
create trigger validate_phase9_study_plan_day_trigger
before insert or update on public.study_plan_days
for each row execute function public.validate_phase9_study_plan_day();

create or replace function public.validate_phase9_study_plan()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if auth.role() not in ('authenticated', 'service_role') then
    return new;
  end if;
  if new.owner_id is null
    or new.daily_minutes not between 10 and 240
    or new.review_length_minutes not between 5 and 240
    or new.preferred_weekdays is null
    or cardinality(new.preferred_weekdays) not between 1 and 7
    or exists (
      select 1
      from unnest(new.preferred_weekdays) weekday
      where weekday not between 0 and 6
    )
    or exists (
      select 1
      from unnest(new.preferred_weekdays) weekday
      group by weekday
      having count(*) > 1
    )
    or btrim(coalesce(new.timezone, '')) = ''
    or length(new.timezone) > 100
    or new.target_exam_date is not null and new.target_exam_date < current_date
  then
    raise exception 'invalid_study_plan';
  end if;
  if exists (
    select 1
    from unnest(coalesce(new.priority_subject_ids, '{}'::uuid[])) subject_id
    where not exists (
      select 1
      from public.subjects s
      where s.id = subject_id and s.owner_id = new.owner_id
    )
  ) then
    raise exception 'subject_not_owned';
  end if;
  begin
    perform timezone(new.timezone, now());
  exception
    when invalid_parameter_value then
      raise exception 'invalid_timezone';
  end;
  return new;
end;
$$;

drop trigger if exists validate_phase9_study_plan_trigger on public.study_plans;
create trigger validate_phase9_study_plan_trigger
before insert or update on public.study_plans
for each row execute function public.validate_phase9_study_plan();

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
grant insert, update, delete on public.study_plans, public.study_plan_days to authenticated;
grant update (override_difficulty) on public.difficulty_preferences to authenticated;

grant select, insert, update, delete on public.learning_events, public.mastery_snapshots,
  public.difficulty_preferences, public.spaced_repetition_items, public.smart_review_recommendations,
  public.study_plans, public.study_plan_days to service_role;

create policy "owners read learning events" on public.learning_events for select
  using (owner_id = (select auth.uid()));
create policy "owners read mastery" on public.mastery_snapshots for select
  using (owner_id = (select auth.uid()));
create policy "owners read difficulty" on public.difficulty_preferences for select
  using (owner_id = (select auth.uid()));
create policy "owners manage difficulty override" on public.difficulty_preferences for update
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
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
  attempt public.assessment_attempts%rowtype;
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
  select a.* into attempt
  from public.assessment_attempts a
  where a.id = p_attempt_id
    and a.owner_id = p_owner_id
  for update;
  if attempt.id is null or attempt.status not in ('submitted', 'expired') then
    return jsonb_build_object('ok', false, 'error', 'assessment_not_finalized');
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
    p_owner_id,
    'objective:' || p_attempt_id::text || ':' || p_attempt_question_id::text,
    'objective_answer',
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

create or replace function public.save_phase9_study_plan(
  p_owner_id uuid,
  p_target_exam_date date,
  p_daily_minutes integer,
  p_preferred_weekdays smallint[],
  p_priority_subject_ids uuid[],
  p_review_length_minutes integer,
  p_timezone text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_daily_minutes not between 10 and 240
    or p_review_length_minutes not between 5 and 240
    or p_preferred_weekdays is null
    or cardinality(p_preferred_weekdays) not between 1 and 7
    or exists (
      select 1
      from unnest(p_preferred_weekdays) weekday
      where weekday not between 0 and 6
    )
    or exists (
      select 1
      from unnest(p_preferred_weekdays) weekday
      group by weekday
      having count(*) > 1
    )
    or p_timezone is null
    or btrim(p_timezone) = ''
    or length(p_timezone) > 100
    or p_target_exam_date is not null and p_target_exam_date < current_date
  then
    return jsonb_build_object('ok', false, 'error', 'invalid_study_plan');
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_priority_subject_ids, '{}'::uuid[])) subject_id
    where not exists (
      select 1
      from public.subjects s
      where s.id = subject_id and s.owner_id = p_owner_id
    )
  ) then
    return jsonb_build_object('ok', false, 'error', 'subject_not_owned');
  end if;
  insert into public.study_plans (
    owner_id, target_exam_date, daily_minutes, preferred_weekdays,
    priority_subject_ids, review_length_minutes, timezone
  ) values (
    p_owner_id, p_target_exam_date, p_daily_minutes, p_preferred_weekdays,
    coalesce(p_priority_subject_ids, '{}'::uuid[]), p_review_length_minutes, btrim(p_timezone)
  )
  on conflict (owner_id) do update set
    target_exam_date = excluded.target_exam_date,
    daily_minutes = excluded.daily_minutes,
    preferred_weekdays = excluded.preferred_weekdays,
    priority_subject_ids = excluded.priority_subject_ids,
    review_length_minutes = excluded.review_length_minutes,
    timezone = excluded.timezone,
    updated_at = timezone('utc', now());
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.save_phase9_study_plan(uuid, date, integer, smallint[], uuid[], integer, text) from public, anon, authenticated;
grant execute on function public.save_phase9_study_plan(uuid, date, integer, smallint[], uuid[], integer, text) to service_role;
