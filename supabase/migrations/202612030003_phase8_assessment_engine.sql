do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'review_sessions_id_owner_id_key') then
    alter table public.review_sessions add constraint review_sessions_id_owner_id_key unique (id, owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'generated_questions_id_owner_id_key') then
    alter table public.generated_questions add constraint generated_questions_id_owner_id_key unique (id, owner_id);
  end if;
end;
$$;

create table if not exists public.assessment_modes (
  mode_code text primary key check (mode_code in ('learning', 'exam')),
  display_name text not null,
  immediate_feedback boolean not null,
  requires_timer boolean not null,
  results_after_submit boolean not null
);

insert into public.assessment_modes (mode_code, display_name, immediate_feedback, requires_timer, results_after_submit)
values ('learning', 'Learning Mode', true, false, false), ('exam', 'Exam Mode', false, true, true)
on conflict (mode_code) do update set display_name = excluded.display_name,
  immediate_feedback = excluded.immediate_feedback, requires_timer = excluded.requires_timer,
  results_after_submit = excluded.results_after_submit;

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null,
  mode_code text not null references public.assessment_modes(mode_code) on delete restrict,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'expired')),
  submission_reason text check (submission_reason in ('manual', 'time_expired')),
  started_at timestamptz not null default clock_timestamp(),
  submitted_at timestamptz,
  foreign key (review_session_id, owner_id) references public.review_sessions(id, owner_id) on delete cascade,
  unique (id, owner_id),
  check ((status = 'in_progress' and submitted_at is null and submission_reason is null)
      or (status <> 'in_progress' and submitted_at is not null and submission_reason is not null))
);

create table if not exists public.assessment_attempt_questions (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  owner_id uuid not null,
  generated_question_id uuid not null,
  question_order integer not null check (question_order > 0),
  question_type text not null check (question_type in ('multiple_choice', 'true_false', 'identification', 'multiple_response', 'conceptual', 'situational', 'essay')),
  question_payload jsonb not null,
  subject_label text not null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  possible_points numeric(7, 2) not null check (possible_points > 0),
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  unique (attempt_id, question_order),
  unique (id, attempt_id, owner_id),
  check (not (question_payload ? 'correctAnswer') and not (question_payload ? 'correctAnswers')
    and not (question_payload ? 'acceptedAlternatives') and not (question_payload ? 'explanation')
    and not (question_payload ? 'expectedKeyConcepts') and not (question_payload ? 'criteria'))
);

create table if not exists public.assessment_attempt_answer_keys (
  attempt_question_id uuid primary key,
  attempt_id uuid not null,
  owner_id uuid not null,
  generated_question_id uuid not null,
  answer_payload jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade
);

create table if not exists public.assessment_responses (
  attempt_question_id uuid primary key,
  attempt_id uuid not null,
  owner_id uuid not null,
  response_payload jsonb,
  is_flagged boolean not null default false,
  saved_at timestamptz not null default clock_timestamp(),
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade,
  check (response_payload is null or jsonb_typeof(response_payload) in ('string', 'array'))
);

create table if not exists public.assessment_objective_scores (
  attempt_question_id uuid primary key,
  attempt_id uuid not null,
  owner_id uuid not null,
  answered boolean not null,
  is_correct boolean,
  earned_points numeric(7, 2) not null default 0 check (earned_points >= 0),
  possible_points numeric(7, 2) not null check (possible_points > 0),
  revealed_correct_answer jsonb,
  explanation text,
  accepted_alternatives jsonb not null default '[]'::jsonb check (jsonb_typeof(accepted_alternatives) = 'array'),
  scored_at timestamptz not null default clock_timestamp(),
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade,
  check ((answered and is_correct is not null) or (not answered and is_correct is null)),
  check (earned_points <= possible_points)
);

create table if not exists public.assessment_essay_evaluations (
  attempt_question_id uuid primary key,
  attempt_id uuid not null,
  owner_id uuid not null,
  evaluation_status text not null check (evaluation_status in ('pending', 'completed', 'failed', 'unanswered')),
  score numeric(7, 2),
  possible_points numeric(7, 2) not null default 100 check (possible_points > 0),
  rubric_results jsonb,
  feedback text,
  evaluator_kind text check (evaluator_kind in ('deterministic_mock', 'provider', 'instructor')),
  evaluator_model text,
  evaluated_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade,
  check ((evaluation_status = 'completed' and score is not null and feedback is not null and evaluated_at is not null)
      or (evaluation_status <> 'completed' and score is null)),
  check (score is null or (score >= 0 and score <= possible_points))
);

create table if not exists public.assessment_timers (
  attempt_id uuid primary key,
  owner_id uuid not null,
  duration_seconds integer not null check (duration_seconds between 60 and 21600),
  started_at timestamptz not null,
  deadline_at timestamptz not null,
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  check (deadline_at > started_at)
);

create table if not exists public.assessment_summaries (
  attempt_id uuid primary key,
  owner_id uuid not null,
  objective_correct_count integer not null default 0 check (objective_correct_count >= 0),
  objective_incorrect_count integer not null default 0 check (objective_incorrect_count >= 0),
  objective_unanswered_count integer not null default 0 check (objective_unanswered_count >= 0),
  objective_score numeric(9, 2) not null default 0 check (objective_score >= 0),
  objective_possible numeric(9, 2) not null default 0 check (objective_possible >= 0),
  essay_score numeric(9, 2),
  essay_possible numeric(9, 2) not null default 0 check (essay_possible >= 0),
  essay_pending_count integer not null default 0 check (essay_pending_count >= 0),
  essay_unanswered_count integer not null default 0 check (essay_unanswered_count >= 0),
  overall_score numeric(7, 2),
  completion_seconds integer not null default 0 check (completion_seconds >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  check (objective_score <= objective_possible or objective_possible = 0),
  check (essay_score is null or essay_score <= essay_possible),
  check (overall_score is null or (overall_score >= 0 and overall_score <= 100))
);

create table if not exists public.assessment_subject_summaries (
  attempt_id uuid not null,
  owner_id uuid not null,
  subject_key text not null,
  subject_label text not null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  objective_correct_count integer not null default 0,
  objective_incorrect_count integer not null default 0,
  objective_unanswered_count integer not null default 0,
  objective_score numeric(9, 2) not null default 0,
  objective_possible numeric(9, 2) not null default 0,
  essay_score numeric(9, 2),
  essay_possible numeric(9, 2) not null default 0,
  essay_pending_count integer not null default 0,
  essay_unanswered_count integer not null default 0,
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  primary key (attempt_id, subject_key)
);

create table if not exists public.mistake_review_history (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  attempt_question_id uuid not null,
  owner_id uuid not null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade
);

create index if not exists assessment_attempts_owner_status_idx on public.assessment_attempts(owner_id, status, started_at desc);
create index if not exists assessment_attempts_session_idx on public.assessment_attempts(review_session_id, owner_id, started_at desc);
create index if not exists assessment_attempt_questions_attempt_order_idx on public.assessment_attempt_questions(attempt_id, question_order);
create index if not exists assessment_responses_owner_attempt_idx on public.assessment_responses(owner_id, attempt_id);
create index if not exists assessment_essay_status_idx on public.assessment_essay_evaluations(owner_id, evaluation_status, updated_at desc);
create index if not exists mistake_review_history_owner_created_idx on public.mistake_review_history(owner_id, created_at desc);

alter table public.assessment_modes enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_attempt_questions enable row level security;
alter table public.assessment_attempt_answer_keys enable row level security;
alter table public.assessment_responses enable row level security;
alter table public.assessment_objective_scores enable row level security;
alter table public.assessment_essay_evaluations enable row level security;
alter table public.assessment_timers enable row level security;
alter table public.assessment_summaries enable row level security;
alter table public.assessment_subject_summaries enable row level security;
alter table public.mistake_review_history enable row level security;

revoke all on public.assessment_modes, public.assessment_attempts, public.assessment_attempt_questions,
  public.assessment_attempt_answer_keys, public.assessment_responses, public.assessment_objective_scores, public.assessment_essay_evaluations,
  public.assessment_timers, public.assessment_summaries, public.assessment_subject_summaries,
  public.mistake_review_history from public, anon, authenticated;
grant select on public.assessment_modes, public.assessment_attempts, public.assessment_attempt_questions,
  public.assessment_responses, public.assessment_objective_scores, public.assessment_essay_evaluations,
  public.assessment_timers, public.assessment_summaries, public.assessment_subject_summaries,
  public.mistake_review_history to authenticated;
grant select, insert, update, delete on public.assessment_modes, public.assessment_attempts,
  public.assessment_attempt_questions, public.assessment_attempt_answer_keys, public.assessment_responses, public.assessment_objective_scores,
  public.assessment_essay_evaluations, public.assessment_timers, public.assessment_summaries,
  public.assessment_subject_summaries, public.mistake_review_history to service_role;

create policy "authenticated users read assessment modes"
  on public.assessment_modes for select to authenticated using (true);
create policy "owners read assessment attempts"
  on public.assessment_attempts for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners read their attempt questions"
  on public.assessment_attempt_questions for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners read their assessment responses"
  on public.assessment_responses for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.owner_id = (select auth.uid())
    )
  );
create policy "owners read authorized objective feedback"
  on public.assessment_objective_scores for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.owner_id = (select auth.uid())
        and (a.status in ('submitted', 'expired') or (a.mode_code = 'learning' and answered))
    )
  );
create policy "owners read submitted essay evaluations"
  on public.assessment_essay_evaluations for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.owner_id = (select auth.uid()) and a.status in ('submitted', 'expired')
    )
  );
create policy "owners read their assessment timers"
  on public.assessment_timers for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners read available assessment summaries"
  on public.assessment_summaries for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.owner_id = (select auth.uid())
        and (a.status in ('submitted', 'expired') or a.mode_code = 'learning')
    )
  );
create policy "owners read submitted subject summaries"
  on public.assessment_subject_summaries for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assessment_attempts a
      where a.id = attempt_id and a.owner_id = (select auth.uid()) and a.status in ('submitted', 'expired')
    )
  );
create policy "owners read their mistake review history"
  on public.mistake_review_history for select to authenticated using (owner_id = (select auth.uid()));

create or replace function public.normalize_assessment_text(p_value text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select lower(btrim(regexp_replace(normalize(coalesce(p_value, ''), NFKC), '\s+', ' ', 'g')));
$$;
revoke all on function public.normalize_assessment_text(text) from public, anon, authenticated;

create or replace function public.score_assessment_objective(
  p_question_type text,
  p_response jsonb,
  p_answer_payload jsonb
) returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  expected_values text[];
  submitted_values text[];
  submitted_text text;
  answered boolean := false;
  correct boolean := false;
begin
  if p_question_type = 'multiple_response' then
    if jsonb_typeof(p_response) = 'array' then
      select coalesce(array_agg(value order by value), '{}'::text[]) into submitted_values
      from (
        select distinct public.normalize_assessment_text(item.value) as value
        from jsonb_array_elements_text(p_response) item
        where public.normalize_assessment_text(item.value) <> ''
      ) normalized;
      answered := cardinality(submitted_values) > 0;
      if jsonb_typeof(p_answer_payload->'correctAnswers') = 'array' then
        select coalesce(array_agg(value order by value), '{}'::text[]) into expected_values
        from (
          select distinct public.normalize_assessment_text(item.value) as value
          from jsonb_array_elements_text(p_answer_payload->'correctAnswers') item
          where public.normalize_assessment_text(item.value) <> ''
        ) normalized;
      else
        expected_values := array[public.normalize_assessment_text(p_answer_payload->>'correctAnswer')];
      end if;
      correct := answered and cardinality(expected_values) > 0 and submitted_values = expected_values;
    end if;
  elsif jsonb_typeof(p_response) = 'string' then
    submitted_text := public.normalize_assessment_text(p_response #>> '{}');
    answered := submitted_text <> '';
    correct := answered and (
      submitted_text = public.normalize_assessment_text(p_answer_payload->>'correctAnswer')
      or exists (
        select 1 from jsonb_array_elements_text(coalesce(p_answer_payload->'acceptedAlternatives', '[]'::jsonb)) item
        where submitted_text = public.normalize_assessment_text(item.value)
      )
    );
  end if;

  return jsonb_build_object(
    'answered', answered,
    'isCorrect', case when answered then correct else null end,
    'earnedPoints', case when correct then 1 else 0 end,
    'possiblePoints', 1,
    'correctAnswer', p_answer_payload->'correctAnswer',
    'correctAnswers', p_answer_payload->'correctAnswers',
    'acceptedAlternatives', coalesce(p_answer_payload->'acceptedAlternatives', '[]'::jsonb),
    'explanation', p_answer_payload->'explanation'
  );
end;
$$;
revoke all on function public.score_assessment_objective(text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.refresh_assessment_summary(p_attempt_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  attempt_started timestamptz;
  attempt_submitted timestamptz;
begin
  select started_at, submitted_at into attempt_started, attempt_submitted
  from public.assessment_attempts where id = p_attempt_id and owner_id = p_owner_id;
  if attempt_started is null or attempt_submitted is null then return; end if;

  insert into public.assessment_summaries (
    attempt_id, owner_id, objective_correct_count, objective_incorrect_count, objective_unanswered_count,
    objective_score, objective_possible, essay_score, essay_possible, essay_pending_count, essay_unanswered_count, overall_score, completion_seconds
  )
  select p_attempt_id, p_owner_id,
    count(*) filter (where q.question_type <> 'essay' and s.answered and s.is_correct),
    count(*) filter (where q.question_type <> 'essay' and s.answered and not s.is_correct),
    count(*) filter (where q.question_type <> 'essay' and not s.answered),
    coalesce(sum(s.earned_points) filter (where q.question_type <> 'essay'), 0),
    coalesce(sum(s.possible_points) filter (where q.question_type <> 'essay'), 0),
    case when count(*) filter (where q.question_type = 'essay' and e.evaluation_status in ('pending', 'failed')) > 0 then null
      else coalesce(sum(e.score) filter (where q.question_type = 'essay' and e.evaluation_status = 'completed'), 0) end,
    coalesce(sum(e.possible_points) filter (where q.question_type = 'essay'), 0),
    count(*) filter (where q.question_type = 'essay' and e.evaluation_status in ('pending', 'failed')),
    count(*) filter (where q.question_type = 'essay' and e.evaluation_status = 'unanswered'),
    case
      when count(*) filter (where q.question_type = 'essay' and e.evaluation_status in ('pending', 'failed')) > 0 then null
      when coalesce(sum(s.possible_points) filter (where q.question_type <> 'essay'), 0)
         + coalesce(sum(e.possible_points) filter (where q.question_type = 'essay'), 0) = 0 then null
      else round(100 * (
        coalesce(sum(s.earned_points) filter (where q.question_type <> 'essay'), 0)
        + coalesce(sum(e.score) filter (where q.question_type = 'essay' and e.evaluation_status = 'completed'), 0)
      ) / nullif(
        coalesce(sum(s.possible_points) filter (where q.question_type <> 'essay'), 0)
        + coalesce(sum(e.possible_points) filter (where q.question_type = 'essay'), 0), 0
      ), 2)
    end,
    greatest(0, floor(extract(epoch from (attempt_submitted - attempt_started)))::integer)
  from public.assessment_attempt_questions q
  left join public.assessment_objective_scores s on s.attempt_question_id = q.id
  left join public.assessment_essay_evaluations e on e.attempt_question_id = q.id
  where q.attempt_id = p_attempt_id and q.owner_id = p_owner_id
  on conflict (attempt_id) do update set
    objective_correct_count = excluded.objective_correct_count,
    objective_incorrect_count = excluded.objective_incorrect_count,
    objective_unanswered_count = excluded.objective_unanswered_count,
    objective_score = excluded.objective_score,
    objective_possible = excluded.objective_possible,
    essay_score = excluded.essay_score,
    essay_possible = excluded.essay_possible,
    essay_pending_count = excluded.essay_pending_count,
    essay_unanswered_count = excluded.essay_unanswered_count,
    overall_score = excluded.overall_score,
    completion_seconds = excluded.completion_seconds,
    updated_at = clock_timestamp();

  delete from public.assessment_subject_summaries where attempt_id = p_attempt_id and owner_id = p_owner_id;
  insert into public.assessment_subject_summaries (
    attempt_id, owner_id, subject_key, subject_label, blueprint_subject_id,
    objective_correct_count, objective_incorrect_count, objective_unanswered_count,
    objective_score, objective_possible, essay_score, essay_possible, essay_pending_count, essay_unanswered_count
  )
  select p_attempt_id, p_owner_id,
    coalesce(q.blueprint_subject_id::text, 'custom:' || lower(q.subject_label)),
    q.subject_label, q.blueprint_subject_id,
    count(*) filter (where q.question_type <> 'essay' and s.answered and s.is_correct),
    count(*) filter (where q.question_type <> 'essay' and s.answered and not s.is_correct),
    count(*) filter (where q.question_type <> 'essay' and not s.answered),
    coalesce(sum(s.earned_points) filter (where q.question_type <> 'essay'), 0),
    coalesce(sum(s.possible_points) filter (where q.question_type <> 'essay'), 0),
    case when count(*) filter (where q.question_type = 'essay' and e.evaluation_status in ('pending', 'failed')) > 0 then null
      else coalesce(sum(e.score) filter (where q.question_type = 'essay' and e.evaluation_status = 'completed'), 0) end,
    coalesce(sum(e.possible_points) filter (where q.question_type = 'essay'), 0),
    count(*) filter (where q.question_type = 'essay' and e.evaluation_status in ('pending', 'failed')),
    count(*) filter (where q.question_type = 'essay' and e.evaluation_status = 'unanswered')
  from public.assessment_attempt_questions q
  left join public.assessment_objective_scores s on s.attempt_question_id = q.id
  left join public.assessment_essay_evaluations e on e.attempt_question_id = q.id
  where q.attempt_id = p_attempt_id and q.owner_id = p_owner_id
  group by coalesce(q.blueprint_subject_id::text, 'custom:' || lower(q.subject_label)), q.subject_label, q.blueprint_subject_id;
end;
$$;
revoke all on function public.refresh_assessment_summary(uuid, uuid) from public, anon, authenticated;

create or replace function public.start_assessment_attempt(
  p_owner_id uuid,
  p_review_session_id uuid,
  p_mode_code text,
  p_duration_seconds integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  session_owner uuid;
  ready_job_id uuid;
  new_attempt_id uuid;
  question_total integer;
  key_total integer;
  v_started_at timestamptz;
  deadline_at timestamptz;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_mode_code not in ('learning', 'exam') then
    return jsonb_build_object('ok', false, 'error', 'invalid_mode');
  end if;
  if p_mode_code = 'exam' and (p_duration_seconds is null or p_duration_seconds not between 60 and 21600) then
    return jsonb_build_object('ok', false, 'error', 'invalid_duration');
  end if;

  select owner_id into session_owner from public.review_sessions where id = p_review_session_id;
  if session_owner is distinct from p_owner_id then
    return jsonb_build_object('ok', false, 'error', 'session_not_owned');
  end if;
  select id into ready_job_id from public.ai_generation_jobs
  where review_session_id = p_review_session_id and owner_id = p_owner_id and status = 'ready'
  order by completed_at desc nulls last, created_at desc limit 1;
  if ready_job_id is null then
    return jsonb_build_object('ok', false, 'error', 'ready_question_set_required');
  end if;
  if exists (
    select 1 from public.generated_questions q
    where q.job_id = ready_job_id and q.owner_id = p_owner_id
      and not exists (select 1 from public.generated_question_answers answer
        where answer.question_id = q.id and answer.owner_id = p_owner_id)
  ) then return jsonb_build_object('ok', false, 'error', 'complete_answer_key_required'); end if;

  insert into public.assessment_attempts(owner_id, review_session_id, mode_code)
  values (p_owner_id, p_review_session_id, p_mode_code)
  returning id, started_at into new_attempt_id, v_started_at;

  insert into public.assessment_attempt_questions (
    attempt_id, owner_id, generated_question_id, question_order, question_type, question_payload,
    subject_label, blueprint_subject_id, competency_id, possible_points
  )
  select new_attempt_id, p_owner_id, q.id,
    row_number() over (order by q.created_at, q.id)::integer,
    q.question_type, q.question_payload,
    coalesce(s.official_name, q.question_payload->>'subjectReference', 'Unassigned subject'),
    q.blueprint_subject_id, q.competency_id,
    case when q.question_type = 'essay' then 100 else 1 end
  from public.generated_questions q
  left join public.exam_blueprint_subjects s on s.id = q.blueprint_subject_id
  where q.job_id = ready_job_id and q.owner_id = p_owner_id;
  get diagnostics question_total = row_count;
  if question_total = 0 then
    delete from public.assessment_attempts where id = new_attempt_id and owner_id = p_owner_id;
    return jsonb_build_object('ok', false, 'error', 'no_questions');
  end if;

  insert into public.assessment_attempt_answer_keys(attempt_question_id, attempt_id, owner_id, generated_question_id, answer_payload)
  select aq.id, new_attempt_id, p_owner_id, aq.generated_question_id, answer.answer_payload
  from public.assessment_attempt_questions aq
  join public.generated_question_answers answer
    on answer.question_id = aq.generated_question_id and answer.owner_id = p_owner_id
  where aq.attempt_id = new_attempt_id and aq.owner_id = p_owner_id;
  get diagnostics key_total = row_count;
  if key_total <> question_total then
    delete from public.assessment_attempts where id = new_attempt_id and owner_id = p_owner_id;
    return jsonb_build_object('ok', false, 'error', 'answer_key_snapshot_incomplete');
  end if;

  if p_mode_code = 'exam' then
    deadline_at := v_started_at + make_interval(secs => p_duration_seconds);
    insert into public.assessment_timers(attempt_id, owner_id, duration_seconds, started_at, deadline_at)
    values (new_attempt_id, p_owner_id, p_duration_seconds, v_started_at, deadline_at);
  end if;

  return jsonb_build_object('ok', true, 'attemptId', new_attempt_id, 'mode', p_mode_code,
    'questionCount', question_total, 'startedAt', v_started_at, 'deadlineAt', deadline_at);
end;
$$;

create or replace function public.finalize_assessment_attempt(
  p_attempt_id uuid,
  p_owner_id uuid,
  p_reason text,
  p_force_expired boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target public.assessment_attempts%rowtype;
  timer public.assessment_timers%rowtype;
  final_reason text;
  final_status text;
begin
  select * into target from public.assessment_attempts
  where id = p_attempt_id and owner_id = p_owner_id for update;
  if target.id is null then return jsonb_build_object('ok', false, 'error', 'attempt_not_found'); end if;
  if target.status <> 'in_progress' then
    return jsonb_build_object('ok', true, 'alreadySubmitted', true, 'status', target.status);
  end if;
  if p_reason is null or p_reason not in ('manual', 'time_expired') then
    return jsonb_build_object('ok', false, 'error', 'invalid_submission_reason');
  end if;

  select * into timer from public.assessment_timers where attempt_id = p_attempt_id and owner_id = p_owner_id;
  if target.mode_code = 'exam' then
    if timer.attempt_id is null then return jsonb_build_object('ok', false, 'error', 'timer_missing'); end if;
    if p_force_expired and timer.deadline_at > clock_timestamp() then
      return jsonb_build_object('ok', false, 'error', 'deadline_not_reached');
    end if;
    final_reason := case when timer.deadline_at <= clock_timestamp() then 'time_expired' else 'manual' end;
  else
    final_reason := 'manual';
  end if;
  final_status := case when final_reason = 'time_expired' then 'expired' else 'submitted' end;

  if exists (
    select 1 from public.assessment_attempt_questions q
    where q.attempt_id = p_attempt_id and q.owner_id = p_owner_id and q.question_type <> 'essay'
      and not exists (select 1 from public.assessment_attempt_answer_keys answer
        where answer.attempt_question_id = q.id and answer.owner_id = p_owner_id)
  ) then raise exception 'An objective answer key is unavailable for this attempt'; end if;

  insert into public.assessment_objective_scores (
    attempt_question_id, attempt_id, owner_id, answered, is_correct, earned_points, possible_points,
    revealed_correct_answer, explanation, accepted_alternatives
  )
  select q.id, p_attempt_id, p_owner_id,
    (score.value->>'answered')::boolean,
    (score.value->>'isCorrect')::boolean,
    (score.value->>'earnedPoints')::numeric,
    q.possible_points,
    case when score.value->'correctAnswers' is not null and score.value->'correctAnswers' <> 'null'::jsonb
      then score.value->'correctAnswers' else score.value->'correctAnswer' end,
    score.value->>'explanation', coalesce(score.value->'acceptedAlternatives', '[]'::jsonb)
  from public.assessment_attempt_questions q
  left join public.assessment_responses r on r.attempt_question_id = q.id and r.owner_id = p_owner_id
  join public.assessment_attempt_answer_keys answer on answer.attempt_question_id = q.id and answer.owner_id = p_owner_id
  cross join lateral (select public.score_assessment_objective(q.question_type, r.response_payload, answer.answer_payload) as value) score
  where q.attempt_id = p_attempt_id and q.owner_id = p_owner_id and q.question_type <> 'essay'
  on conflict (attempt_question_id) do update set
    answered = excluded.answered, is_correct = excluded.is_correct, earned_points = excluded.earned_points,
    possible_points = excluded.possible_points, revealed_correct_answer = excluded.revealed_correct_answer,
    explanation = excluded.explanation, accepted_alternatives = excluded.accepted_alternatives,
    scored_at = clock_timestamp();

  insert into public.assessment_essay_evaluations(attempt_question_id, attempt_id, owner_id, evaluation_status)
  select q.id, p_attempt_id, p_owner_id,
    case when r.response_payload is null or btrim(coalesce(r.response_payload #>> '{}', '')) = '' then 'unanswered' else 'pending' end
  from public.assessment_attempt_questions q
  left join public.assessment_responses r on r.attempt_question_id = q.id and r.owner_id = p_owner_id
  where q.attempt_id = p_attempt_id and q.owner_id = p_owner_id and q.question_type = 'essay'
  on conflict (attempt_question_id) do nothing;

  update public.assessment_attempts
  set status = final_status, submission_reason = final_reason, submitted_at = clock_timestamp()
  where id = p_attempt_id and owner_id = p_owner_id and status = 'in_progress';
  perform public.refresh_assessment_summary(p_attempt_id, p_owner_id);
  return jsonb_build_object('ok', true, 'status', final_status, 'submissionReason', final_reason);
end;
$$;

create or replace function public.save_assessment_response(
  p_owner_id uuid,
  p_attempt_id uuid,
  p_attempt_question_id uuid,
  p_response_payload jsonb,
  p_is_flagged boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target public.assessment_attempts%rowtype;
  target_question public.assessment_attempt_questions%rowtype;
  timer public.assessment_timers%rowtype;
  answer_payload jsonb;
  normalized_response jsonb;
  score_result jsonb;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  normalized_response := case
    when p_response_payload = 'null'::jsonb then null
    else p_response_payload
  end;
  if normalized_response is not null and jsonb_typeof(normalized_response) not in ('string', 'array') then
    return jsonb_build_object('ok', false, 'error', 'invalid_response_shape');
  end if;
  select * into target from public.assessment_attempts
  where id = p_attempt_id and owner_id = p_owner_id for update;
  if target.id is null then return jsonb_build_object('ok', false, 'error', 'attempt_not_found'); end if;
  if target.status <> 'in_progress' then return jsonb_build_object('ok', false, 'error', 'attempt_closed'); end if;
  if target.mode_code = 'exam' then
    select * into timer from public.assessment_timers where attempt_id = p_attempt_id and owner_id = p_owner_id;
    if timer.attempt_id is null then return jsonb_build_object('ok', false, 'error', 'timer_missing'); end if;
    if timer.deadline_at <= clock_timestamp() then
      perform public.finalize_assessment_attempt(p_attempt_id, p_owner_id, 'time_expired', true);
      return jsonb_build_object('ok', false, 'error', 'deadline_expired');
    end if;
  end if;

  select * into target_question from public.assessment_attempt_questions
  where id = p_attempt_question_id and attempt_id = p_attempt_id and owner_id = p_owner_id;
  if target_question.id is null then return jsonb_build_object('ok', false, 'error', 'question_not_in_attempt'); end if;
  if jsonb_typeof(normalized_response) = 'array' and target_question.question_type <> 'multiple_response' then
    return jsonb_build_object('ok', false, 'error', 'array_response_only_for_multiple_response');
  end if;
  if normalized_response is not null and target_question.question_type = 'multiple_response'
    and jsonb_typeof(normalized_response) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'multiple_response_requires_array');
  end if;
  if jsonb_typeof(normalized_response) = 'array' and (
    jsonb_array_length(normalized_response) > 8
    or exists (
      select 1 from jsonb_array_elements(normalized_response) item
      where jsonb_typeof(item.value) <> 'string'
        or length(btrim(item.value #>> '{}')) not between 1 and 500
        or public.normalize_assessment_text(item.value #>> '{}') = ''
    )
  ) then
    return jsonb_build_object('ok', false, 'error', 'invalid_multiple_response_items');
  end if;

  if target.mode_code = 'learning' and target_question.question_type <> 'essay' then
    select key.answer_payload into answer_payload from public.assessment_attempt_answer_keys key
    where key.attempt_question_id = target_question.id and key.owner_id = p_owner_id;
    if answer_payload is null then return jsonb_build_object('ok', false, 'error', 'answer_key_missing'); end if;
    score_result := public.score_assessment_objective(target_question.question_type, normalized_response, answer_payload);
  end if;

  insert into public.assessment_responses(attempt_question_id, attempt_id, owner_id, response_payload, is_flagged, saved_at)
  values (p_attempt_question_id, p_attempt_id, p_owner_id, normalized_response, coalesce(p_is_flagged, false), clock_timestamp())
  on conflict (attempt_question_id) do update set
    response_payload = excluded.response_payload, is_flagged = excluded.is_flagged,
    saved_at = clock_timestamp();

  if target.mode_code = 'learning' and target_question.question_type <> 'essay' then
    if not coalesce((score_result->>'answered')::boolean, false) then
      delete from public.assessment_objective_scores
      where attempt_question_id = target_question.id and owner_id = p_owner_id;
      return jsonb_build_object('ok', true, 'mode', 'learning', 'saved', true);
    end if;
    insert into public.assessment_objective_scores (
      attempt_question_id, attempt_id, owner_id, answered, is_correct, earned_points, possible_points,
      revealed_correct_answer, explanation, accepted_alternatives
    ) values (
      target_question.id, p_attempt_id, p_owner_id,
      (score_result->>'answered')::boolean, (score_result->>'isCorrect')::boolean,
      (score_result->>'earnedPoints')::numeric, target_question.possible_points,
      case when score_result->'correctAnswers' is not null and score_result->'correctAnswers' <> 'null'::jsonb
        then score_result->'correctAnswers' else score_result->'correctAnswer' end,
      score_result->>'explanation', coalesce(score_result->'acceptedAlternatives', '[]'::jsonb)
    ) on conflict (attempt_question_id) do update set
      answered = excluded.answered, is_correct = excluded.is_correct, earned_points = excluded.earned_points,
      possible_points = excluded.possible_points, revealed_correct_answer = excluded.revealed_correct_answer,
      explanation = excluded.explanation, accepted_alternatives = excluded.accepted_alternatives,
      scored_at = clock_timestamp();
    return jsonb_build_object('ok', true, 'mode', 'learning', 'feedback', score_result);
  end if;
  return jsonb_build_object('ok', true, 'mode', target.mode_code, 'saved', true);
end;
$$;

create or replace function public.submit_assessment_attempt(
  p_owner_id uuid,
  p_attempt_id uuid,
  p_force_expired boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target public.assessment_attempts%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  select * into target from public.assessment_attempts
  where id = p_attempt_id and owner_id = p_owner_id for update;
  if target.id is null then return jsonb_build_object('ok', false, 'error', 'attempt_not_found'); end if;
  if target.status <> 'in_progress' then
    return jsonb_build_object('ok', true, 'alreadySubmitted', true, 'status', target.status);
  end if;
  return public.finalize_assessment_attempt(p_attempt_id, p_owner_id,
    case when p_force_expired then 'time_expired' else 'manual' end, p_force_expired);
end;
$$;

create or replace function public.save_assessment_essay_evaluation(
  p_owner_id uuid,
  p_attempt_question_id uuid,
  p_score numeric,
  p_feedback text,
  p_rubric_results jsonb,
  p_evaluator_kind text default 'deterministic_mock',
  p_evaluator_model text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  evaluation public.assessment_essay_evaluations%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_score is null or p_score < 0 or p_score > 100 or length(btrim(coalesce(p_feedback, ''))) < 1
    or p_rubric_results is null
    or jsonb_typeof(p_rubric_results) <> 'object'
    or p_evaluator_kind is null
    or p_evaluator_kind not in ('deterministic_mock', 'provider', 'instructor') then
    return jsonb_build_object('ok', false, 'error', 'invalid_evaluation');
  end if;
  -- Serialize essay evaluation and summary refresh for the same attempt.
  perform 1 from public.assessment_attempts a
  join public.assessment_essay_evaluations e on e.attempt_id = a.id and e.owner_id = a.owner_id
  where e.attempt_question_id = p_attempt_question_id and a.owner_id = p_owner_id
  for update of a;
  select e.* into evaluation
  from public.assessment_essay_evaluations e
  join public.assessment_attempts a on a.id = e.attempt_id and a.owner_id = e.owner_id
  join public.assessment_attempt_questions q on q.id = e.attempt_question_id and q.attempt_id = e.attempt_id
  where e.attempt_question_id = p_attempt_question_id and e.owner_id = p_owner_id
    and q.question_type = 'essay' and a.status in ('submitted', 'expired')
  for update of e;
  if evaluation.attempt_question_id is null then return jsonb_build_object('ok', false, 'error', 'evaluation_unavailable'); end if;
  if evaluation.evaluation_status not in ('pending', 'failed') then
    return jsonb_build_object('ok', true, 'alreadyEvaluated', true, 'status', evaluation.evaluation_status);
  end if;
  update public.assessment_essay_evaluations
  set evaluation_status = 'completed', score = p_score, feedback = left(p_feedback, 5000),
      rubric_results = p_rubric_results, evaluator_kind = p_evaluator_kind,
      evaluator_model = nullif(left(coalesce(p_evaluator_model, ''), 120), ''),
      evaluated_at = clock_timestamp(), updated_at = clock_timestamp()
  where attempt_question_id = p_attempt_question_id and owner_id = p_owner_id;
  perform public.refresh_assessment_summary(evaluation.attempt_id, p_owner_id);
  return jsonb_build_object('ok', true, 'status', 'completed');
end;
$$;

create or replace function public.record_mistake_review(
  p_owner_id uuid,
  p_attempt_id uuid,
  p_attempt_question_id uuid,
  p_review_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_id uuid;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if not exists (
    select 1 from public.assessment_attempt_questions q
    join public.assessment_attempts a on a.id = q.attempt_id and a.owner_id = q.owner_id
    join public.assessment_objective_scores s on s.attempt_question_id = q.id and s.owner_id = q.owner_id
    where q.id = p_attempt_question_id and q.attempt_id = p_attempt_id and q.owner_id = p_owner_id
      and s.is_correct = false and a.status in ('submitted', 'expired')
  ) then return jsonb_build_object('ok', false, 'error', 'mistake_review_unavailable'); end if;
  insert into public.mistake_review_history(attempt_id, attempt_question_id, owner_id, review_note)
  values (p_attempt_id, p_attempt_question_id, p_owner_id, nullif(left(coalesce(p_review_note, ''), 1000), ''))
  returning id into new_id;
  return jsonb_build_object('ok', true, 'historyId', new_id);
end;
$$;

revoke all on function public.start_assessment_attempt(uuid, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.finalize_assessment_attempt(uuid, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.save_assessment_response(uuid, uuid, uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.submit_assessment_attempt(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.save_assessment_essay_evaluation(uuid, uuid, numeric, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.record_mistake_review(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.start_assessment_attempt(uuid, uuid, text, integer) to service_role;
grant execute on function public.save_assessment_response(uuid, uuid, uuid, jsonb, boolean) to service_role;
grant execute on function public.submit_assessment_attempt(uuid, uuid, boolean) to service_role;
grant execute on function public.save_assessment_essay_evaluation(uuid, uuid, numeric, text, jsonb, text, text) to service_role;
grant execute on function public.record_mistake_review(uuid, uuid, uuid, text) to service_role;