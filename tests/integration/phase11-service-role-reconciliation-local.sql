\set ON_ERROR_STOP on

-- Disposable-local only. Postgres creates the synthetic fixtures; service_role
-- runs the application operation probes. The proposal and all fixture changes
-- are rolled back with the outer transaction.
begin;

\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql

select gen_random_uuid()::text as owner_id,
       gen_random_uuid()::text as review_session_id,
       gen_random_uuid()::text as attempt_id,
       gen_random_uuid()::text as attempt_question_id,
       gen_random_uuid()::text as generated_question_id,
       gen_random_uuid()::text as blueprint_id,
       gen_random_uuid()::text as blueprint_subject_id
\gset

create temporary table phase11_upsert_fixture (
  owner_id uuid not null,
  review_session_id uuid not null,
  attempt_question_id uuid not null,
  blueprint_id uuid not null,
  blueprint_subject_id uuid not null
) on commit drop;
insert into phase11_upsert_fixture (
  owner_id, review_session_id, attempt_question_id, blueprint_id, blueprint_subject_id
) values (
  :'owner_id', :'review_session_id', :'attempt_question_id',
  :'blueprint_id', :'blueprint_subject_id'
);
grant select on phase11_upsert_fixture to service_role;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data
) values (
  :'owner_id',
  'authenticated',
  'authenticated',
  'phase11-' || :'owner_id' || '@example.test',
  '',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Phase 11 synthetic"}'::jsonb
);

insert into public.exam_blueprints (
  id, blueprint_code, version, title, status
) values (
  :'blueprint_id',
  'phase11-' || :'blueprint_id',
  1,
  'Synthetic local permission probe',
  'draft'
);

insert into public.exam_blueprint_subjects (
  id, blueprint_id, subject_code, official_name, weight_percentage, sort_order
) values (
  :'blueprint_subject_id',
  :'blueprint_id',
  'PHASE11',
  'Synthetic local subject',
  100,
  1
);

insert into public.review_sessions (
  id, owner_id, title, format, objective_count, essay_count,
  difficulty, language, coverage_summary, review_mode, exam_blueprint_id
) values (
  :'review_session_id',
  :'owner_id',
  'Phase 11 upsert permission probe',
  'quiz',
  1,
  0,
  'easy',
  'english',
  'Synthetic local-only fixture',
  'prc_tos',
  :'blueprint_id'
);

insert into public.assessment_attempts (id, owner_id, review_session_id, mode_code)
values (:'attempt_id', :'owner_id', :'review_session_id', 'learning');

insert into public.assessment_attempt_questions (
  id, attempt_id, owner_id, generated_question_id, question_order,
  question_type, question_payload, subject_label, possible_points
) values (
  :'attempt_question_id',
  :'attempt_id',
  :'owner_id',
  :'generated_question_id',
  1,
  'multiple_choice',
  '{"question":"Synthetic local permission probe"}'::jsonb,
  'Synthetic',
  1
);

insert into public.assessment_responses (
  attempt_question_id, attempt_id, owner_id, response_payload
) values (
  :'attempt_question_id',
  :'attempt_id',
  :'owner_id',
  '"synthetic response"'::jsonb
);

insert into public.assessment_attempt_answer_keys (
  attempt_question_id, attempt_id, owner_id, generated_question_id, answer_payload
) values (
  :'attempt_question_id',
  :'attempt_id',
  :'owner_id',
  :'generated_question_id',
  '{"correctAnswer":"synthetic"}'::jsonb
);

insert into public.spaced_repetition_items (
  owner_id, source_attempt_question_id, subject_key, subject_label,
  interval_index, due_at, lapse_count
) values (
  :'owner_id', :'attempt_question_id', 'stale-phase11', 'Stale synthetic value',
  3, now() - interval '1 day', 4
);

revoke all privileges on table public.spaced_repetition_items from service_role;
grant insert, update on table public.spaced_repetition_items to service_role;

do $minimal_acl_precondition$
begin
  if not pg_catalog.has_table_privilege(
    'service_role', 'public.spaced_repetition_items', 'INSERT'
  ) or not pg_catalog.has_table_privilege(
    'service_role', 'public.spaced_repetition_items', 'UPDATE'
  ) then
    raise exception 'The test role does not have the proposed INSERT/UPDATE privileges';
  end if;
  if pg_catalog.has_table_privilege(
    'service_role', 'public.spaced_repetition_items', 'SELECT'
  ) then
    raise exception 'The test role unexpectedly has SELECT on spaced_repetition_items';
  end if;
  if exists (
    select 1
    from pg_catalog.pg_attribute a
    where a.attrelid = 'public.spaced_repetition_items'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and pg_catalog.has_column_privilege(
        'service_role', a.attrelid, a.attname, 'SELECT'
      )
  ) then
    raise exception 'The test role unexpectedly has column-level SELECT';
  end if;
end;
$minimal_acl_precondition$;

grant select (owner_id) on table public.spaced_repetition_items to service_role;
set local role service_role;
do $missing_conflict_column_probe$
declare
  fixture_owner uuid;
  fixture_question uuid;
  denied boolean := false;
  message text;
begin
  select owner_id, attempt_question_id
  into fixture_owner, fixture_question
  from pg_temp.phase11_upsert_fixture;

  begin
    insert into public.spaced_repetition_items (
      owner_id, source_attempt_question_id, subject_key, subject_label,
      interval_index, due_at, lapse_count
    ) values (
      fixture_owner, fixture_question, 'synthetic-phase11', 'Synthetic probe',
      0, now() + interval '1 day', 1
    )
    on conflict (owner_id, source_attempt_question_id) do update
    set subject_label = excluded.subject_label;
  exception when insufficient_privilege then
    get stacked diagnostics message = message_text;
    denied := message like 'permission denied for table spaced_repetition_items%';
  end;
  if not denied then
    raise exception 'ON CONFLICT unexpectedly succeeded with SELECT on owner_id alone';
  end if;
end;
$missing_conflict_column_probe$;
reset role;

revoke select (owner_id) on table public.spaced_repetition_items from service_role;
grant select (source_attempt_question_id) on table public.spaced_repetition_items to service_role;
set local role service_role;
do $missing_owner_column_probe$
declare
  fixture_owner uuid;
  fixture_question uuid;
  denied boolean := false;
  message text;
begin
  select owner_id, attempt_question_id
  into fixture_owner, fixture_question
  from pg_temp.phase11_upsert_fixture;

  begin
    insert into public.spaced_repetition_items (
      owner_id, source_attempt_question_id, subject_key, subject_label,
      interval_index, due_at, lapse_count
    ) values (
      fixture_owner, fixture_question, 'synthetic-phase11', 'Synthetic probe',
      0, now() + interval '1 day', 1
    )
    on conflict (owner_id, source_attempt_question_id) do update
    set subject_label = excluded.subject_label;
  exception when insufficient_privilege then
    get stacked diagnostics message = message_text;
    denied := message like 'permission denied for table spaced_repetition_items%';
  end;
  if not denied then
    raise exception 'ON CONFLICT unexpectedly succeeded with SELECT on source_attempt_question_id alone';
  end if;
end;
$missing_owner_column_probe$;
reset role;

grant select (owner_id, source_attempt_question_id)
  on table public.spaced_repetition_items to service_role;
set local role service_role;
do $column_only_conflict_probe$
declare
  fixture_owner uuid;
  fixture_question uuid;
  denied boolean := false;
  message text;
begin
  select owner_id, attempt_question_id
  into fixture_owner, fixture_question
  from pg_temp.phase11_upsert_fixture;

  begin
    insert into public.spaced_repetition_items (
      owner_id, source_attempt_question_id, subject_key, subject_label,
      interval_index, due_at, lapse_count
    ) values (
      fixture_owner, fixture_question, 'synthetic-phase11', 'Synthetic probe',
      0, now() + interval '1 day', 1
    )
    on conflict (owner_id, source_attempt_question_id) do update
    set subject_label = excluded.subject_label;
  exception when insufficient_privilege then
    get stacked diagnostics message = message_text;
    denied := message like 'permission denied for table spaced_repetition_items%';
  end;
  if not denied then
    raise exception 'ON CONFLICT unexpectedly succeeded with SELECT only on both key columns';
  end if;
end;
$column_only_conflict_probe$;
reset role;

revoke select (owner_id, source_attempt_question_id)
  on table public.spaced_repetition_items from service_role;
grant select on table public.spaced_repetition_items to service_role;
set local role service_role;
insert into public.spaced_repetition_items (
  owner_id, source_attempt_question_id, subject_key, subject_label,
  interval_index, due_at, lapse_count
) values (
  :'owner_id',
  :'attempt_question_id',
  'custom:Synthetic',
  'Synthetic',
  0,
  clock_timestamp() + interval '24 hours',
  1
)
on conflict (owner_id, source_attempt_question_id) do update
set owner_id = excluded.owner_id,
    source_attempt_question_id = excluded.source_attempt_question_id,
    subject_key = excluded.subject_key,
    subject_label = excluded.subject_label,
    interval_index = excluded.interval_index,
    due_at = excluded.due_at,
    lapse_count = excluded.lapse_count;
reset role;

do $minimal_acl_upsert_assertions$
declare
  fixture_owner uuid;
  fixture_question uuid;
begin
  select owner_id, attempt_question_id
  into fixture_owner, fixture_question
  from phase11_upsert_fixture;

  if (
    select count(*)
    from public.spaced_repetition_items
    where owner_id = fixture_owner
      and source_attempt_question_id = fixture_question
  ) <> 1 then
    raise exception 'The application upsert did not update its existing conflict row';
  end if;
  if not pg_catalog.has_table_privilege(
    'service_role', 'public.spaced_repetition_items', 'SELECT'
  ) then
    raise exception 'The tested table-level SELECT privilege is not effective';
  end if;
  if not exists (
    select 1
    from public.spaced_repetition_items
    where owner_id = fixture_owner
      and source_attempt_question_id = fixture_question
      and subject_key = 'custom:Synthetic'
      and subject_label = 'Synthetic'
      and interval_index = 0
      and due_at between clock_timestamp() + interval '23 hours'
        and clock_timestamp() + interval '25 hours'
      and lapse_count = 1
  ) then
    raise exception 'The application upsert payload did not replace the stale row';
  end if;
end;
$minimal_acl_upsert_assertions$;

set local role service_role;

do $runtime_select_operations$
declare
  table_name text;
  required_select_tables text[] := array[
    'assessment_attempt_questions',
    'assessment_essay_evaluations',
    'assessment_responses',
    'assessment_attempt_answer_keys',
    'assessment_attempts',
    'assessment_objective_scores',
    'learning_events',
    'assessment_subject_summaries'
  ];
begin
  if cardinality(required_select_tables) <> 8 then
    raise exception 'Expected eight runtime SELECT tables';
  end if;

  foreach table_name in array required_select_tables loop
    execute pg_catalog.format('SELECT 1 FROM public.%I LIMIT 0', table_name);
  end loop;
end;
$runtime_select_operations$;

do $runtime_assessment_read_assertions$
declare
  fixture_question uuid;
begin
  select attempt_question_id into fixture_question
  from pg_temp.phase11_upsert_fixture;
  if (
    select count(*) from public.assessment_attempt_questions
    where id = fixture_question
  ) <> 1 then
    raise exception 'service_role could not read the synthetic assessment question';
  end if;
  if (
    select count(*) from public.assessment_attempt_answer_keys
    where attempt_question_id = fixture_question
  ) <> 1 then
    raise exception 'service_role could not read the synthetic protected answer key';
  end if;
end;
$runtime_assessment_read_assertions$;

insert into public.difficulty_preferences (
  owner_id, recommended_difficulty, explanation, sample_count
) values (
  :'owner_id', 'easy', 'Synthetic local permission probe', 1
)
on conflict (owner_id) do update
set recommended_difficulty = excluded.recommended_difficulty,
    explanation = excluded.explanation,
    sample_count = excluded.sample_count;

insert into public.difficulty_preferences (
  owner_id, recommended_difficulty, explanation, sample_count
) values (
  :'owner_id', 'hard', 'Synthetic local permission probe updated', 2
)
on conflict (owner_id) do update
set recommended_difficulty = excluded.recommended_difficulty,
    explanation = excluded.explanation,
    sample_count = excluded.sample_count;

insert into public.mastery_snapshots (
  owner_id, subject_key, subject_label, status, explanation
) values (
  :'owner_id', 'phase11-runtime-probe', 'Synthetic local subject',
  'insufficient', 'Synthetic local permission probe'
);

insert into public.review_session_tos_subjects (
  review_session_id, blueprint_id, blueprint_subject_id,
  official_weight_percentage, allocated_objective_count,
  allocated_essay_count, sort_order
) values (
  :'review_session_id', :'blueprint_id', :'blueprint_subject_id',
  100, 1, 0, 1
);

do $runtime_denied_operations$
declare
  table_name text;
  denied boolean;
  denied_select_tables text[] := array[
    'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
    'ai_usage_logs', 'assessment_modes', 'assessment_summaries', 'assessment_timers',
    'exam_blueprint_source_references', 'exam_blueprint_subjects', 'exam_blueprints',
    'exam_competencies', 'exam_competency_source_references', 'exam_source_references',
    'generated_question_answers', 'generated_questions', 'material_chunks',
    'material_sections', 'materials', 'mistake_review_history',
    'phase9_repetition_cycles', 'profiles', 'review_session_sources', 'review_sessions',
    'smart_review_recommendations', 'study_plan_days', 'study_plans', 'subjects',
    'topics', 'user_material_tos_mappings'
  ];
begin
  if cardinality(denied_select_tables) <> 30 then
    raise exception 'Expected 30 tables to deny runtime SELECT';
  end if;

  foreach table_name in array denied_select_tables loop
    denied := false;
    begin
      execute pg_catalog.format('SELECT 1 FROM public.%I LIMIT 0', table_name);
    exception when insufficient_privilege then
      denied := true;
    end;
    if not denied then
      raise exception 'service_role unexpectedly read public.%', table_name;
    end if;
  end loop;

  denied := false;
  begin
    delete from public.assessment_attempt_questions where false;
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'service_role unexpectedly deleted from a SELECT-only runtime table';
  end if;

  denied := false;
  begin
    update public.mastery_snapshots set explanation = explanation where false;
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'service_role unexpectedly updated an INSERT-only runtime table';
  end if;

  denied := false;
  begin
    truncate table public.assessment_attempt_questions;
  exception when insufficient_privilege then
    denied := true;
  end;
  if not denied then
    raise exception 'service_role unexpectedly truncated a runtime table';
  end if;
end;
$runtime_denied_operations$;

reset role;

do $runtime_dml_assertions$
declare
  fixture_owner uuid;
  fixture_session uuid;
begin
  select owner_id, review_session_id
  into fixture_owner, fixture_session
  from phase11_upsert_fixture;

  if not exists (
    select 1
    from public.difficulty_preferences
    where owner_id = fixture_owner
      and recommended_difficulty = 'hard'
      and sample_count = 2
  ) then
    raise exception 'service_role difficulty preference insert/update did not persist';
  end if;
  if not exists (
    select 1
    from public.mastery_snapshots
    where owner_id = fixture_owner
      and subject_key = 'phase11-runtime-probe'
  ) then
    raise exception 'service_role mastery snapshot insert did not persist';
  end if;
  if (
    select count(*)
    from public.review_session_tos_subjects
    where review_session_id = fixture_session
  ) <> 1 then
    raise exception 'service_role TOS allocation insert did not persist';
  end if;
end;
$runtime_dml_assertions$;

select 'phase11_runtime_privilege_operations=passed' as result;
select 'phase11_minimal_spaced_repetition_upsert=passed' as result;
rollback;
