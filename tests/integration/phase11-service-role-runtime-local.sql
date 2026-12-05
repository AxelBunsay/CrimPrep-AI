\set ON_ERROR_STOP on

-- Disposable-local only. Run as the local postgres administrator; only the
-- application RPC and direct-table operations switch to service_role.
begin;

\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql

do $phase11_probe_name_preflight$
begin
  if to_regclass('public.phase11_default_table_probe') is not null
    or to_regclass('public.phase11_default_sequence_probe') is not null
    or to_regprocedure('public.phase11_default_function_probe()') is not null then
    raise exception 'A default-privilege probe object already exists; refusing to overwrite it';
  end if;
end;
$phase11_probe_name_preflight$;

create table public.phase11_default_table_probe (id bigint);
create sequence public.phase11_default_sequence_probe;
create function public.phase11_default_function_probe()
returns integer
language sql
as 'select 1';

do $phase11_default_acl_assertions$
declare
  api_role text;
  privilege_name text;
begin
  if not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'phase11_default_table_probe'
      and c.relrowsecurity
  ) then
    raise exception 'The CREATE TABLE event trigger did not enable RLS';
  end if;

  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    foreach privilege_name in array array[
      'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
    ] loop
      if pg_catalog.has_table_privilege(
        api_role, 'public.phase11_default_table_probe', privilege_name
      ) then
        raise exception 'New public table unexpectedly grants % to %', privilege_name, api_role;
      end if;
    end loop;

    foreach privilege_name in array array['USAGE', 'SELECT', 'UPDATE'] loop
      if pg_catalog.has_sequence_privilege(
        api_role, 'public.phase11_default_sequence_probe', privilege_name
      ) then
        raise exception 'New public sequence unexpectedly grants % to %', privilege_name, api_role;
      end if;
    end loop;
  end loop;

  if not exists (
    select 1
    from pg_catalog.aclexplode(
      pg_catalog.acldefault('f', 'postgres'::regrole)
    ) acl
    where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
  ) then
    raise exception 'Expected PostgreSQL implicit global PUBLIC EXECUTE to be present';
  end if;
  if not pg_catalog.has_function_privilege(
    'anon', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) or not pg_catalog.has_function_privilege(
    'authenticated', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) or not pg_catalog.has_function_privilege(
    'service_role', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) then
    raise exception 'Schema-scoped function REVOKE unexpectedly removed inherited global PUBLIC EXECUTE';
  end if;
end;
$phase11_default_acl_assertions$;

revoke all on function public.phase11_default_function_probe()
  from public, anon, authenticated, service_role;
grant execute on function public.phase11_default_function_probe() to service_role;

do $phase11_explicit_function_acl_assertions$
begin
  if (select p.proacl is null
      from pg_catalog.pg_proc p
      where p.oid = 'public.phase11_default_function_probe()'::regprocedure) then
    raise exception 'The application function probe has no explicit ACL';
  end if;
  if pg_catalog.has_function_privilege(
    'anon', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) or pg_catalog.has_function_privilege(
    'authenticated', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) or not pg_catalog.has_function_privilege(
    'service_role', 'public.phase11_default_function_probe()', 'EXECUTE'
  ) then
    raise exception 'Explicit function ACL did not restrict execution to service_role';
  end if;
end;
$phase11_explicit_function_acl_assertions$;

create temporary table phase11_runtime_state (
  owner_id uuid primary key,
  other_owner_id uuid not null,
  subject_id uuid not null,
  material_id uuid not null,
  chunk_id uuid not null,
  session_id uuid not null,
  other_session_id uuid not null,
  job_id uuid,
  quota_job_id uuid,
  reservation_attempt_id uuid,
  provider_attempt_id uuid,
  learning_attempt_id uuid,
  exam_attempt_id uuid,
  objective_question_id uuid,
  essay_question_id uuid,
  exam_objective_question_id uuid,
  exam_essay_question_id uuid,
  repetition_id uuid,
  plan_id uuid,
  study_day_date date
) on commit drop;

create temporary table phase11_rpc_results (
  rpc_name text primary key,
  passed boolean not null
) on commit drop;

insert into phase11_runtime_state (
  owner_id, other_owner_id, subject_id, material_id, chunk_id,
  session_id, other_session_id
) values (
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
);

grant select, update on phase11_runtime_state to service_role, authenticated;
grant insert on phase11_rpc_results to service_role;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data
)
select owner_id, 'authenticated', 'authenticated',
  'phase11-' || owner_id::text || '@example.test', '',
  now(), '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Phase 11 synthetic owner"}'::jsonb
from phase11_runtime_state
union all
select other_owner_id, 'authenticated', 'authenticated',
  'phase11-' || other_owner_id::text || '@example.test', '',
  now(), '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Phase 11 synthetic other owner"}'::jsonb
from phase11_runtime_state;

insert into public.subjects (id, owner_id, name)
select subject_id, owner_id, 'Phase 11 synthetic subject'
from phase11_runtime_state;

insert into public.materials (
  id, owner_id, subject_id, title, material_type, processing_status
)
select material_id, owner_id, subject_id,
  'Phase 11 synthetic educational material', 'text', 'ready'
from phase11_runtime_state;

insert into public.material_chunks (id, owner_id, material_id, content, chunk_index)
select chunk_id, owner_id, material_id,
  'Synthetic educational passage: evidence supports a defensible conclusion.',
  0
from phase11_runtime_state;

insert into public.review_sessions (
  id, owner_id, title, format, objective_count, essay_count,
  difficulty, language, coverage_summary, review_mode
)
select session_id, owner_id, 'Phase 11 deterministic mock review',
  'mixed', 1, 1, 'easy', 'english',
  'Synthetic educational material only.', 'custom'
from phase11_runtime_state
union all
select other_session_id, other_owner_id,
  'Phase 11 owner-isolation review', 'quiz', 1, 0,
  'easy', 'english', 'Synthetic owner-isolation fixture.', 'custom'
from phase11_runtime_state;

update public.ai_quota_config
set app_limit = 10000, user_limit = 1, window_minutes = 60,
    reservation_timeout_minutes = 10
where id = true;

do $phase11_admin_fixture_assertions$
declare
  owner_id uuid;
begin
  select s.owner_id into owner_id from phase11_runtime_state s;
  if not exists (select 1 from public.profiles where id = owner_id)
    or not exists (
      select 1 from public.profiles p
      join phase11_runtime_state s on p.id = s.other_owner_id
    ) then
    raise exception 'The Auth user trigger did not create both synthetic profiles';
  end if;

  update public.profiles
  set updated_at = '2000-01-01 00:00:00+00'
  where id = owner_id;
  if not exists (
    select 1 from public.profiles
    where id = owner_id and updated_at > '2020-01-01 00:00:00+00'
  ) then
    raise exception 'The profiles updated_at trigger did not replace the stale timestamp';
  end if;
end;
$phase11_admin_fixture_assertions$;

select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

do $phase11_new_object_access_tests$
declare
  denied boolean := false;
begin
  if public.phase11_default_function_probe() <> 1 then
    raise exception 'An explicitly granted application function did not execute';
  end if;

  begin
    execute 'select id from public.phase11_default_table_probe';
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'service_role unexpectedly queried a newly created table without a grant';
  end if;

  denied := false;
  begin
    perform pg_catalog.nextval('public.phase11_default_sequence_probe');
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'service_role unexpectedly advanced a newly created sequence without a grant';
  end if;
end;
$phase11_new_object_access_tests$;

do $phase11_ai_and_attempt_rpc_assertions$
declare
  fixture phase11_runtime_state%rowtype;
  v_reservation_id uuid;
  v_provider_attempt_id uuid;
  v_job_id uuid;
  v_quota_job_id uuid;
  learning_result jsonb;
  exam_result jsonb;
  quota_allowed boolean;
begin
  select * into fixture from pg_temp.phase11_runtime_state;

  v_job_id := public.create_ai_generation_job(
    fixture.owner_id, fixture.session_id, 'mixed', 1, 1, 'easy', 'english',
    'phase11-source-' || fixture.owner_id::text,
    'phase11-config-' || fixture.owner_id::text,
    array[fixture.chunk_id], 'phase11-primary-' || fixture.owner_id::text
  );
  if v_job_id is null then raise exception 'create_ai_generation_job returned NULL'; end if;
  update pg_temp.phase11_runtime_state set job_id = v_job_id;
  insert into pg_temp.phase11_rpc_results values ('create_ai_generation_job', true);

  select r.reservation_attempt_id, r.allowed
  into v_reservation_id, quota_allowed
  from public.reserve_ai_quota(fixture.owner_id, v_job_id) r;
  if v_reservation_id is null or not quota_allowed then
    raise exception 'reserve_ai_quota did not allow the first synthetic job';
  end if;
  update pg_temp.phase11_runtime_state
  set reservation_attempt_id = v_reservation_id
  where owner_id = fixture.owner_id;
  insert into pg_temp.phase11_rpc_results values ('reserve_ai_quota', true);

  if not public.update_ai_generation_status(
    fixture.owner_id, v_job_id, 'generating', null, 'test-mock', 'synthetic-v1'
  ) then raise exception 'update_ai_generation_status did not enter generating'; end if;
  insert into pg_temp.phase11_rpc_results values ('update_ai_generation_status', true);

  v_provider_attempt_id := gen_random_uuid();
  update pg_temp.phase11_runtime_state
  set provider_attempt_id = v_provider_attempt_id
  where owner_id = fixture.owner_id;
  if not public.record_ai_provider_attempt(
    fixture.owner_id, v_job_id, v_reservation_id, v_provider_attempt_id,
    'test-mock', 'synthetic-v1', 'attempted', 1, 'generation_request'
  ) then raise exception 'record_ai_provider_attempt rejected the deterministic mock attempt'; end if;
  insert into pg_temp.phase11_rpc_results values ('record_ai_provider_attempt', true);

  if not public.finalize_ai_generation(
    fixture.owner_id,
    v_job_id,
    jsonb_build_array(jsonb_build_object(
      'type', 'multiple_choice',
      'question', 'Which statement is supported by the synthetic passage?',
      'options', jsonb_build_array('Evidence supports conclusions', 'Evidence is irrelevant'),
      'difficulty', 'easy',
      'subjectReference', 'Phase 11 synthetic subject',
      'topicReference', 'Evidence',
      'sourceChunkIds', jsonb_build_array(fixture.chunk_id::text)
    )),
    jsonb_build_array(jsonb_build_object(
      'prompt', 'Explain how evidence supports a conclusion.',
      'difficulty', 'easy',
      'sourceChunkIds', jsonb_build_array(fixture.chunk_id::text)
    )),
    jsonb_build_array(jsonb_build_object(
      'correctAnswer', 'Evidence supports conclusions',
      'explanation', 'The synthetic passage says evidence supports a defensible conclusion.',
      'acceptedAlternatives', jsonb_build_array()
    )),
    jsonb_build_array(jsonb_build_object(
      'expectedKeyConcepts', jsonb_build_array('evidence', 'conclusion'),
      'criteria', jsonb_build_array('Identifies evidence', 'Connects evidence to a conclusion')
    ))
  ) then raise exception 'finalize_ai_generation rejected the deterministic mock payload'; end if;
  insert into pg_temp.phase11_rpc_results values ('finalize_ai_generation', true);

  if not public.store_ai_cache(
    fixture.owner_id, v_job_id,
    'phase11-source-' || fixture.owner_id::text,
    'phase11-config-' || fixture.owner_id::text,
    '{"objectiveCount":1,"essayCount":1}'::jsonb,
    60
  ) then raise exception 'store_ai_cache rejected the safe public cache summary'; end if;
  insert into pg_temp.phase11_rpc_results values ('store_ai_cache', true);

  if not public.settle_ai_usage(
    fixture.owner_id, v_job_id, v_reservation_id,
    'test-mock', 'synthetic-v1', 'settled', 1, 'generation_request'
  ) then raise exception 'settle_ai_usage did not settle the mock reservation'; end if;
  insert into pg_temp.phase11_rpc_results values ('settle_ai_usage', true);

  v_quota_job_id := public.create_ai_generation_job(
    fixture.owner_id, fixture.session_id, 'quiz', 1, 0, 'easy', 'english',
    'phase11-quota-source-' || fixture.owner_id::text,
    'phase11-config-' || fixture.owner_id::text,
    array[fixture.chunk_id], 'phase11-quota-' || fixture.owner_id::text
  );
  update pg_temp.phase11_runtime_state
  set quota_job_id = v_quota_job_id
  where owner_id = fixture.owner_id;
  select r.reservation_attempt_id, r.allowed
  into v_reservation_id, quota_allowed
  from public.reserve_ai_quota(fixture.owner_id, v_quota_job_id) r;
  if quota_allowed then raise exception 'reserve_ai_quota exceeded the synthetic user limit'; end if;
  if not public.update_ai_generation_status(
    fixture.owner_id, v_quota_job_id, 'quota_exhausted',
    'Synthetic local quota test.', null, null
  ) then raise exception 'Quota-exhausted job could not be finalized'; end if;

  learning_result := public.start_assessment_attempt(
    fixture.owner_id, fixture.session_id, 'learning', null
  );
  if coalesce((learning_result->>'ok')::boolean, false) is false then
    raise exception 'Learning Mode attempt failed: %', learning_result;
  end if;
  update pg_temp.phase11_runtime_state
  set learning_attempt_id = (learning_result->>'attemptId')::uuid
  where owner_id = fixture.owner_id;

  exam_result := public.start_assessment_attempt(
    fixture.owner_id, fixture.session_id, 'exam', 60
  );
  if coalesce((exam_result->>'ok')::boolean, false) is false then
    raise exception 'Exam Mode attempt failed: %', exam_result;
  end if;
  update pg_temp.phase11_runtime_state
  set exam_attempt_id = (exam_result->>'attemptId')::uuid
  where owner_id = fixture.owner_id;

  update pg_temp.phase11_runtime_state s
  set objective_question_id = (
        select q.id from public.assessment_attempt_questions q
        where q.attempt_id = s.learning_attempt_id and q.question_type <> 'essay'
      ),
      essay_question_id = (
        select q.id from public.assessment_attempt_questions q
        where q.attempt_id = s.learning_attempt_id and q.question_type = 'essay'
      ),
      exam_objective_question_id = (
        select q.id from public.assessment_attempt_questions q
        where q.attempt_id = s.exam_attempt_id and q.question_type <> 'essay'
      ),
      exam_essay_question_id = (
        select q.id from public.assessment_attempt_questions q
        where q.attempt_id = s.exam_attempt_id and q.question_type = 'essay'
      );

  if nullif(exam_result->>'deadlineAt', '') is null
    or (exam_result->>'deadlineAt')::timestamptz <= clock_timestamp() then
    raise exception 'Exam Mode did not return a future deadline';
  end if;
  if not exists (
    select 1 from public.assessment_attempt_answer_keys k
    join pg_temp.phase11_runtime_state s
      on s.learning_attempt_id = k.attempt_id
     and s.objective_question_id = k.attempt_question_id
  ) then raise exception 'The protected synthetic answer key was not snapshotted'; end if;

  insert into pg_temp.phase11_rpc_results values ('start_assessment_attempt', true);
end;
$phase11_ai_and_attempt_rpc_assertions$;

reset role;
select pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
select pg_catalog.set_config(
  'request.jwt.claims',
  json_build_object(
    'role', 'authenticated',
    'sub', (select owner_id::text from phase11_runtime_state)
  )::text,
  true
);
select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select owner_id::text from phase11_runtime_state),
  true
);
set local role authenticated;

do $phase11_owner_isolation_assertions$
declare
  fixture phase11_runtime_state%rowtype;
  visible_count integer;
  denied boolean := false;
begin
  select * into fixture from pg_temp.phase11_runtime_state;
  if not exists (
    select 1 from public.assessment_attempts a
    where a.id = fixture.learning_attempt_id and a.status = 'in_progress'
  ) then raise exception 'The synthetic Learning Mode attempt is not in progress'; end if;
  if not exists (
    select 1 from public.review_sessions r
    where r.id = fixture.session_id and r.owner_id = fixture.owner_id
  ) then raise exception 'Authenticated owner cannot read the owner-owned review session'; end if;
  if exists (
    select 1 from public.review_sessions r
    where r.id = fixture.other_session_id
  ) then raise exception 'Authenticated owner can read another owner''s review session'; end if;

  begin
    select count(*) into visible_count
    from public.assessment_attempt_answer_keys k
    where k.attempt_id = fixture.learning_attempt_id;
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'Authenticated role unexpectedly queried protected answer keys before submission';
  end if;

  perform pg_catalog.set_config(
    'request.jwt.claim.sub', fixture.other_owner_id::text, true
  );
  perform pg_catalog.set_config(
    'request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', fixture.other_owner_id::text)::text,
    true
  );
  if not exists (
    select 1 from public.review_sessions r
    where r.id = fixture.other_session_id
  ) or exists (
    select 1 from public.review_sessions r
    where r.id = fixture.session_id
  ) then
    raise exception 'Authenticated owner isolation failed for the second synthetic owner';
  end if;
end;
$phase11_owner_isolation_assertions$;

reset role;
select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

do $phase11_assessment_and_adaptive_rpc_assertions$
declare
  fixture phase11_runtime_state%rowtype;
  response_result jsonb;
  submission_result jsonb;
  essay_result jsonb;
  event_result jsonb;
  plan_result jsonb;
  repetition_result jsonb;
  plan_date date := current_date + 10;
begin
  select * into fixture from pg_temp.phase11_runtime_state;

  response_result := public.save_assessment_response(
    fixture.owner_id, fixture.learning_attempt_id, fixture.objective_question_id,
    '"Wrong synthetic option"'::jsonb, false
  );
  if coalesce((response_result->>'ok')::boolean, false) is false
    or response_result->'feedback'->>'isCorrect' is distinct from 'false' then
    raise exception 'Learning Mode objective response/scoring failed: %', response_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('save_assessment_response', true);

  response_result := public.save_assessment_response(
    fixture.owner_id, fixture.learning_attempt_id, fixture.essay_question_id,
    '"Evidence connects claims to a conclusion."'::jsonb, false
  );
  if coalesce((response_result->>'ok')::boolean, false) is false then
    raise exception 'Learning Mode essay response failed: %', response_result;
  end if;

  response_result := public.save_assessment_response(
    fixture.owner_id, fixture.exam_attempt_id, fixture.exam_objective_question_id,
    '"Evidence supports conclusions"'::jsonb, false
  );
  if coalesce((response_result->>'ok')::boolean, false) is false then
    raise exception 'Exam Mode response failed: %', response_result;
  end if;
  response_result := public.save_assessment_response(
    fixture.owner_id, fixture.exam_attempt_id, fixture.exam_essay_question_id,
    '"Synthetic exam essay response with evidence and reasoning."'::jsonb, false
  );
  if coalesce((response_result->>'ok')::boolean, false) is false then
    raise exception 'Exam Mode essay response failed: %', response_result;
  end if;

  submission_result := public.submit_assessment_attempt(
    fixture.owner_id, fixture.learning_attempt_id, false
  );
  if coalesce((submission_result->>'ok')::boolean, false) is false
    or submission_result->>'status' is distinct from 'submitted' then
    raise exception 'Learning Mode submission failed: %', submission_result;
  end if;
  if not exists (
    select 1 from public.assessment_essay_evaluations e
    where e.attempt_id = fixture.learning_attempt_id
      and e.attempt_question_id = fixture.essay_question_id
      and e.evaluation_status = 'pending'
  ) then raise exception 'Submitted essay was not left pending for evaluation'; end if;

  essay_result := public.save_assessment_essay_evaluation(
    fixture.owner_id, fixture.essay_question_id, 70,
    'Deterministic synthetic feedback: identifies evidence and links it to a conclusion.',
    '{"evidence":true,"reasoning":true}'::jsonb,
    'deterministic_mock', 'phase11-fixed-evaluator-v1'
  );
  if coalesce((essay_result->>'ok')::boolean, false) is false
    or essay_result->>'status' is distinct from 'completed' then
    raise exception 'Deterministic essay evaluation failed: %', essay_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('save_assessment_essay_evaluation', true);

  submission_result := public.submit_assessment_attempt(
    fixture.owner_id, fixture.exam_attempt_id, false
  );
  if coalesce((submission_result->>'ok')::boolean, false) is false
    or submission_result->>'status' is distinct from 'submitted' then
    raise exception 'Exam Mode submission failed: %', submission_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('submit_assessment_attempt', true);

  essay_result := public.record_mistake_review(
    fixture.owner_id, fixture.learning_attempt_id,
    fixture.objective_question_id, 'Synthetic local mistake review.'
  );
  if coalesce((essay_result->>'ok')::boolean, false) is false then
    raise exception 'Mistake review RPC failed: %', essay_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('record_mistake_review', true);

  event_result := public.record_phase9_objective_event(
    fixture.owner_id, fixture.learning_attempt_id, fixture.objective_question_id
  );
  if coalesce((event_result->>'ok')::boolean, false) is false
    or event_result->>'eventId' is null then
    raise exception 'Adaptive objective event RPC failed: %', event_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('record_phase9_objective_event', true);

  insert into public.mastery_snapshots (
    owner_id, subject_key, subject_label, status, score,
    attempted_count, correct_count, repeated_mistake_count, explanation
  ) values (
    fixture.owner_id, 'phase11-synthetic-mastery',
    'Phase 11 synthetic subject', 'low', 20, 5, 1, 1,
    'Synthetic local-only mastery fixture.'
  );

  insert into public.spaced_repetition_items (
    owner_id, source_attempt_question_id, subject_key, subject_label,
    interval_index, due_at, lapse_count
  ) values (
    fixture.owner_id, fixture.objective_question_id,
    'custom:Phase 11 synthetic subject', 'Phase 11 synthetic subject',
    0, clock_timestamp() + interval '24 hours', 1
  )
  on conflict (owner_id, source_attempt_question_id) do update
  set owner_id = excluded.owner_id,
      source_attempt_question_id = excluded.source_attempt_question_id,
      subject_key = excluded.subject_key,
      subject_label = excluded.subject_label,
      interval_index = excluded.interval_index,
      due_at = excluded.due_at,
      lapse_count = excluded.lapse_count;

  update pg_temp.phase11_runtime_state s
  set repetition_id = r.id
  from public.spaced_repetition_items r
  where r.owner_id = s.owner_id
    and r.source_attempt_question_id = s.objective_question_id;

  plan_result := public.save_phase9_study_plan(
    fixture.owner_id, current_date + 90, 30, array[1, 3]::smallint[],
    array[fixture.subject_id], 20, 'Asia/Manila'
  );
  if coalesce((plan_result->>'ok')::boolean, false) is false then
    raise exception 'Study plan save RPC failed: %', plan_result;
  end if;
  update pg_temp.phase11_runtime_state
  set study_day_date = plan_date
  where owner_id = fixture.owner_id;
  insert into pg_temp.phase11_rpc_results values ('save_phase9_study_plan', true);

  update public.spaced_repetition_items r
  set due_at = clock_timestamp() - interval '1 minute'
  from pg_temp.phase11_runtime_state s
  where r.id = s.repetition_id;

  repetition_result := public.authorize_phase9_repetition(
    fixture.owner_id, (select repetition_id from pg_temp.phase11_runtime_state)
  );
  if coalesce((repetition_result->>'ok')::boolean, false) is false
    or repetition_result->>'requestKey' is null then
    raise exception 'Repetition authorization RPC failed: %', repetition_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('authorize_phase9_repetition', true);

  repetition_result := public.complete_phase9_repetition(
    fixture.owner_id,
    (select repetition_id from pg_temp.phase11_runtime_state),
    'good',
    repetition_result->>'requestKey'
  );
  if coalesce((repetition_result->>'ok')::boolean, false) is false then
    raise exception 'Repetition completion RPC failed: %', repetition_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('complete_phase9_repetition', true);

  repetition_result := public.refresh_phase9_smart_review(fixture.owner_id);
  if coalesce((repetition_result->>'ok')::boolean, false) is false
    or (repetition_result->>'pendingRecommendationCount')::integer < 1 then
    raise exception 'Smart-review refresh RPC failed: %', repetition_result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('refresh_phase9_smart_review', true);

  insert into pg_temp.phase11_rpc_results values ('spaced_repetition_application_upsert', true);
end;
$phase11_assessment_and_adaptive_rpc_assertions$;

reset role;
do $phase11_admin_plan_reference$
declare
  fixture phase11_runtime_state%rowtype;
begin
  select * into fixture from phase11_runtime_state;
  update phase11_runtime_state s
  set plan_id = p.id
  from public.study_plans p
  where p.owner_id = fixture.owner_id
    and s.owner_id = fixture.owner_id;
  if not exists (
    select 1 from phase11_runtime_state where plan_id is not null
  ) then raise exception 'The service-role study-plan RPC created no owner plan'; end if;
end;
$phase11_admin_plan_reference$;

select pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
select pg_catalog.set_config(
  'request.jwt.claim.sub',
  (select owner_id::text from phase11_runtime_state),
  true
);
select pg_catalog.set_config(
  'request.jwt.claims',
  json_build_object(
    'role', 'authenticated',
    'sub', (select owner_id::text from phase11_runtime_state)
  )::text,
  true
);
set local role authenticated;

do $phase11_authenticated_study_day_fixture$
declare
  fixture phase11_runtime_state%rowtype;
begin
  select * into fixture from pg_temp.phase11_runtime_state;
  insert into public.study_plan_days (
    owner_id, plan_id, plan_date, planned_minutes, focus, subject_ids
  ) values (
    fixture.owner_id, fixture.plan_id, fixture.study_day_date,
    20, 'Synthetic local plan review', array[fixture.subject_id]
  );
end;
$phase11_authenticated_study_day_fixture$;

reset role;
select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

do $phase11_reschedule_rpc_assertion$
declare
  fixture phase11_runtime_state%rowtype;
  result jsonb;
begin
  select * into fixture from pg_temp.phase11_runtime_state;
  result := public.reschedule_phase9_study_day(
    fixture.owner_id, fixture.study_day_date, fixture.study_day_date + 1
  );
  if coalesce((result->>'ok')::boolean, false) is false then
    raise exception 'Study-plan rescheduling RPC failed: %', result;
  end if;
  insert into pg_temp.phase11_rpc_results values ('reschedule_phase9_study_day', true);
end;
$phase11_reschedule_rpc_assertion$;

reset role;

do $phase11_final_behavior_assertions$
declare
  fixture phase11_runtime_state%rowtype;
  passed_count integer;
  required_rpc text;
  required_rpcs text[] := array[
    'create_ai_generation_job',
    'reserve_ai_quota',
    'update_ai_generation_status',
    'record_ai_provider_attempt',
    'finalize_ai_generation',
    'store_ai_cache',
    'settle_ai_usage',
    'start_assessment_attempt',
    'save_assessment_response',
    'submit_assessment_attempt',
    'save_assessment_essay_evaluation',
    'record_mistake_review',
    'authorize_phase9_repetition',
    'complete_phase9_repetition',
    'save_phase9_study_plan',
    'reschedule_phase9_study_day',
    'record_phase9_objective_event',
    'refresh_phase9_smart_review'
  ];
begin
  select * into fixture from phase11_runtime_state;
  select count(*) into passed_count
  from phase11_rpc_results where passed;
  if passed_count <> 19 then
    raise exception 'Expected 18 RPCs plus the actual application upsert; got %', passed_count;
  end if;
  foreach required_rpc in array required_rpcs loop
    if not exists (
      select 1 from phase11_rpc_results
      where rpc_name = required_rpc and passed
    ) then
      raise exception 'Required runtime RPC was not exercised successfully: %', required_rpc;
    end if;
  end loop;
  if not exists (
    select 1 from phase11_rpc_results
    where rpc_name = 'spaced_repetition_application_upsert' and passed
  ) then raise exception 'The application upsert behavior was not exercised'; end if;

  if (
    select count(*) from public.assessment_essay_evaluations e
    where e.attempt_id in (fixture.learning_attempt_id, fixture.exam_attempt_id)
      and ((e.attempt_id = fixture.learning_attempt_id and e.evaluation_status = 'completed')
        or (e.attempt_id = fixture.exam_attempt_id and e.evaluation_status = 'pending'))
  ) <> 2 then
    raise exception 'Essay completion/pending states were not preserved across both modes';
  end if;
  if not exists (
    select 1 from public.study_plan_days d
    where d.owner_id = fixture.owner_id
      and d.plan_date = fixture.study_day_date + 1
      and d.status = 'rescheduled'
      and d.adjusted_by_user
  ) then
    raise exception 'Authenticated study-day fixture or service-role reschedule did not persist';
  end if;
  if not exists (
    select 1 from public.assessment_objective_scores s
    where s.attempt_id = fixture.learning_attempt_id
      and s.attempt_question_id = fixture.objective_question_id
      and s.is_correct = false
  ) then
    raise exception 'Objective scoring did not persist the expected incorrect result';
  end if;
  if not exists (
    select 1 from public.assessment_summaries s
    where s.attempt_id = fixture.learning_attempt_id
  ) then
    raise exception 'Assessment summary trigger/function did not materialize a summary';
  end if;
  if exists (
    select 1 from public.assessment_attempt_answer_keys k
    where k.owner_id = fixture.other_owner_id
  ) then
    raise exception 'Synthetic owner isolation fixture unexpectedly received another owner''s answer key';
  end if;
end;
$phase11_final_behavior_assertions$;

select 'phase11_rpc_count=18' as result;
select 'phase11_mock_ai_quota_assessments_adaptive_study_plan=passed' as result;
select 'phase11_defaults_rls_trigger_owner_isolation_answer_key=passed' as result;
select rpc_name || '=passed' as result
from phase11_rpc_results
where rpc_name <> 'spaced_repetition_application_upsert'
order by rpc_name;

rollback;
