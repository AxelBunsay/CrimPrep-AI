\set ON_ERROR_STOP on

-- Disposable-local review contract. The proposed ACL changes and assertions
-- run in this transaction and are rolled back.
begin;

\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql

do $service_role_privilege_contract$
declare
  mismatches text;
begin
  if (
    select count(*)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
  ) <> 42 then
    raise exception 'Expected all 42 public application tables';
  end if;

  with expected(table_name, can_select, can_insert, can_update, can_delete) as (
    values
      ('ai_cache', false, false, false, false),
      ('ai_generation_jobs', false, false, false, false),
      ('ai_provider_usage', false, false, false, false),
      ('ai_quota_config', false, false, false, false),
      ('ai_usage_logs', false, false, false, false),
      ('assessment_attempt_answer_keys', true, false, false, false),
      ('assessment_attempt_questions', true, false, false, false),
      ('assessment_attempts', true, false, false, false),
      ('assessment_essay_evaluations', true, false, false, false),
      ('assessment_modes', false, false, false, false),
      ('assessment_objective_scores', true, false, false, false),
      ('assessment_responses', true, false, false, false),
      ('assessment_summaries', false, false, false, false),
      ('assessment_subject_summaries', true, false, false, false),
      ('assessment_timers', false, false, false, false),
      ('difficulty_preferences', true, true, true, false),
      ('exam_blueprint_source_references', false, false, false, false),
      ('exam_blueprint_subjects', false, false, false, false),
      ('exam_blueprints', false, false, false, false),
      ('exam_competencies', false, false, false, false),
      ('exam_competency_source_references', false, false, false, false),
      ('exam_source_references', false, false, false, false),
      ('generated_question_answers', false, false, false, false),
      ('generated_questions', false, false, false, false),
      ('learning_events', true, false, false, false),
      ('mastery_snapshots', false, true, false, false),
      ('material_chunks', false, false, false, false),
      ('material_sections', false, false, false, false),
      ('materials', false, false, false, false),
      ('mistake_review_history', false, false, false, false),
      ('phase9_repetition_cycles', false, false, false, false),
      ('profiles', false, false, false, false),
      ('review_session_sources', false, false, false, false),
      ('review_sessions', false, false, false, false),
      ('review_session_tos_subjects', false, true, false, false),
      ('smart_review_recommendations', false, false, false, false),
      ('spaced_repetition_items', true, true, true, false),
      ('study_plan_days', false, false, false, false),
      ('study_plans', false, false, false, false),
      ('subjects', false, false, false, false),
      ('topics', false, false, false, false),
      ('user_material_tos_mappings', false, false, false, false)
  )
  select string_agg(e.table_name, ', ' order by e.table_name)
  into mismatches
  from expected e
  left join pg_catalog.pg_class c
    on c.relname = e.table_name
   and c.relnamespace = 'public'::regnamespace
  where c.oid is null
    or pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT') is distinct from e.can_select
    or pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT') is distinct from e.can_insert
    or pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE') is distinct from e.can_update
    or pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE') is distinct from e.can_delete
    or pg_catalog.has_table_privilege('service_role', c.oid, 'TRUNCATE')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'REFERENCES')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'TRIGGER')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'MAINTAIN');
  if mismatches is not null then
    raise exception 'Complete 42-table service-role privilege matrix differs: %', mismatches;
  end if;

  with expected(table_name, can_select, can_insert, can_update, can_references) as (
    values
      ('ai_cache', false, false, false, false),
      ('ai_generation_jobs', false, false, false, false),
      ('ai_provider_usage', false, false, false, false),
      ('ai_quota_config', false, false, false, false),
      ('ai_usage_logs', false, false, false, false),
      ('assessment_attempt_answer_keys', true, false, false, false),
      ('assessment_attempt_questions', true, false, false, false),
      ('assessment_attempts', true, false, false, false),
      ('assessment_essay_evaluations', true, false, false, false),
      ('assessment_modes', false, false, false, false),
      ('assessment_objective_scores', true, false, false, false),
      ('assessment_responses', true, false, false, false),
      ('assessment_summaries', false, false, false, false),
      ('assessment_subject_summaries', true, false, false, false),
      ('assessment_timers', false, false, false, false),
      ('difficulty_preferences', true, true, true, false),
      ('exam_blueprint_source_references', false, false, false, false),
      ('exam_blueprint_subjects', false, false, false, false),
      ('exam_blueprints', false, false, false, false),
      ('exam_competencies', false, false, false, false),
      ('exam_competency_source_references', false, false, false, false),
      ('exam_source_references', false, false, false, false),
      ('generated_question_answers', false, false, false, false),
      ('generated_questions', false, false, false, false),
      ('learning_events', true, false, false, false),
      ('mastery_snapshots', false, true, false, false),
      ('material_chunks', false, false, false, false),
      ('material_sections', false, false, false, false),
      ('materials', false, false, false, false),
      ('mistake_review_history', false, false, false, false),
      ('phase9_repetition_cycles', false, false, false, false),
      ('profiles', false, false, false, false),
      ('review_session_sources', false, false, false, false),
      ('review_sessions', false, false, false, false),
      ('review_session_tos_subjects', false, true, false, false),
      ('smart_review_recommendations', false, false, false, false),
      ('spaced_repetition_items', true, true, true, false),
      ('study_plan_days', false, false, false, false),
      ('study_plans', false, false, false, false),
      ('subjects', false, false, false, false),
      ('topics', false, false, false, false),
      ('user_material_tos_mappings', false, false, false, false)
  )
  select string_agg(e.table_name, ', ' order by e.table_name)
  into mismatches
  from expected e
  join pg_catalog.pg_class c
    on c.relname = e.table_name
   and c.relnamespace = 'public'::regnamespace
  join pg_catalog.pg_attribute a
    on a.attrelid = c.oid
   and a.attnum > 0
   and not a.attisdropped
  where (
        pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'SELECT') is distinct from e.can_select
        and not (
          e.table_name = 'mastery_snapshots'
          and a.attname = 'id'
          and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'SELECT')
        )
      )
     or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'INSERT') is distinct from e.can_insert
     or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'UPDATE') is distinct from e.can_update
     or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'REFERENCES') is distinct from e.can_references;
  if mismatches is not null then
    raise exception 'Complete 42-table service-role column matrix differs: %', mismatches;
  end if;
  if not pg_catalog.has_column_privilege(
    'service_role', 'public.mastery_snapshots', 'id', 'SELECT'
  ) then
    raise exception 'service_role lacks the id-only SELECT required by the mastery snapshot upsert';
  end if;

  if (
    select count(*)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = any(array[
        'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
        'generated_question_answers', 'generated_questions', 'material_chunks',
        'material_sections', 'materials', 'profiles', 'review_session_sources',
        'review_sessions', 'subjects', 'topics'
      ])
  ) <> 14 then
    raise exception 'Expected all 14 service-role reconciliation target tables';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = any(array[
        'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
        'generated_question_answers', 'generated_questions', 'material_chunks',
        'material_sections', 'materials', 'profiles', 'review_session_sources',
        'review_sessions', 'subjects', 'topics'
      ])
      and (
        pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'TRUNCATE')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'REFERENCES')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'TRIGGER')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'MAINTAIN')
      )
  ) then
    raise exception 'service_role retains direct table privileges on an internal-only target table';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid
    cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) as p(privilege)
    where n.nspname = 'public'
      and c.relname = any(array[
        'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
        'generated_question_answers', 'generated_questions', 'material_chunks',
        'material_sections', 'materials', 'profiles', 'review_session_sources',
        'review_sessions', 'subjects', 'topics'
      ])
      and a.attnum > 0
      and not a.attisdropped
      and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, p.privilege)
  ) then
    raise exception 'service_role retains effective column privileges on an internal-only target table';
  end if;

  with expected(table_name, can_select, can_insert, can_update, can_delete) as (
    values
      ('assessment_attempt_questions', true, false, false, false),
      ('assessment_essay_evaluations', true, false, false, false),
      ('assessment_responses', true, false, false, false),
      ('assessment_attempt_answer_keys', true, false, false, false),
      ('assessment_attempts', true, false, false, false),
      ('assessment_objective_scores', true, false, false, false),
      ('learning_events', true, false, false, false),
      ('assessment_subject_summaries', true, false, false, false),
      ('difficulty_preferences', true, true, true, false),
      ('mastery_snapshots', false, true, false, false),
      ('spaced_repetition_items', true, true, true, false),
      ('review_session_tos_subjects', false, true, false, false)
  )
  select string_agg(e.table_name, ', ' order by e.table_name)
  into mismatches
  from expected e
  left join pg_catalog.pg_class c
    on c.relname = e.table_name
   and c.relnamespace = 'public'::regnamespace
  where c.oid is null
    or pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT') is distinct from e.can_select
    or pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT') is distinct from e.can_insert
    or pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE') is distinct from e.can_update
    or pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE') is distinct from e.can_delete
    or pg_catalog.has_table_privilege('service_role', c.oid, 'TRUNCATE')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'REFERENCES')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'TRIGGER')
    or pg_catalog.has_table_privilege('service_role', c.oid, 'MAINTAIN');
  if mismatches is not null then
    raise exception 'service_role direct-table privilege matrix differs: %', mismatches;
  end if;

  if exists (
    with expected(table_name, can_select, can_insert, can_update, can_references) as (
      values
        ('assessment_attempt_questions', true, false, false, false),
        ('assessment_essay_evaluations', true, false, false, false),
        ('assessment_responses', true, false, false, false),
        ('assessment_attempt_answer_keys', true, false, false, false),
        ('assessment_attempts', true, false, false, false),
        ('assessment_objective_scores', true, false, false, false),
        ('learning_events', true, false, false, false),
        ('assessment_subject_summaries', true, false, false, false),
        ('difficulty_preferences', true, true, true, false),
        ('mastery_snapshots', false, true, false, false),
        ('spaced_repetition_items', true, true, true, false),
        ('review_session_tos_subjects', false, true, false, false)
    )
    select 1
    from expected e
    join pg_catalog.pg_class c
      on c.relname = e.table_name
     and c.relnamespace = 'public'::regnamespace
    join pg_catalog.pg_attribute a
      on a.attrelid = c.oid
     and a.attnum > 0
     and not a.attisdropped
    where (not e.can_select
           and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'SELECT')
           and not (e.table_name = 'mastery_snapshots' and a.attname = 'id'))
       or (not e.can_insert and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'INSERT'))
       or (not e.can_update and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'UPDATE'))
       or (not e.can_references and pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'REFERENCES'))
  ) then
    raise exception 'service_role retains an unneeded column-level SELECT, INSERT, UPDATE, or REFERENCES privilege';
  end if;

  if not pg_catalog.has_table_privilege(
    'service_role', 'public.spaced_repetition_items', 'SELECT'
  ) then
    raise exception 'service_role lacks table-level SELECT required by ON CONFLICT';
  end if;

  with required_rpc(name) as (
    values
      ('create_ai_generation_job'),
      ('reserve_ai_quota'),
      ('update_ai_generation_status'),
      ('record_ai_provider_attempt'),
      ('finalize_ai_generation'),
      ('store_ai_cache'),
      ('settle_ai_usage'),
      ('start_assessment_attempt'),
      ('save_assessment_response'),
      ('submit_assessment_attempt'),
      ('save_assessment_essay_evaluation'),
      ('record_mistake_review'),
      ('authorize_phase9_repetition'),
      ('complete_phase9_repetition'),
      ('save_phase9_study_plan'),
      ('reschedule_phase9_study_day'),
      ('record_phase9_objective_event'),
      ('refresh_phase9_smart_review')
  )
  select string_agg(r.name, ', ' order by r.name)
  into mismatches
  from required_rpc r
  where not exists (
    select 1 from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = r.name
  )
  or exists (
    select 1 from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = r.name
      and (
        not pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
        or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        or pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      )
  );
  if mismatches is not null then
    raise exception 'Required service-role RPC execution grants differ: %', mismatches;
  end if;

  with internal_function(name) as (
    values
      ('assert_active_blueprint_has_weight_total'),
      ('assert_active_blueprint_weights'),
      ('assign_tos_generated_question_reference'),
      ('finalize_assessment_attempt'),
      ('handle_new_user'),
      ('invalidate_ai_cache_for_owner'),
      ('normalize_assessment_text'),
      ('refresh_assessment_summary'),
      ('rls_auto_enable'),
      ('score_assessment_objective'),
      ('set_profiles_updated_at'),
      ('validate_ai_question_relations')
  )
  select string_agg(f.name, ', ' order by f.name)
  into mismatches
  from internal_function f
  where not exists (
    select 1 from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = f.name
  )
  or exists (
    select 1 from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = f.name
      and (
        pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
        or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        or pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      )
  );
  if mismatches is not null then
    raise exception 'Internal functions have unexpected API-role EXECUTE access: %', mismatches;
  end if;

  with retained_trigger_function(name) as (
    values
      ('assert_verified_competency_has_source'),
      ('validate_phase9_study_plan'),
      ('validate_phase9_study_plan_day')
  )
  select string_agg(f.name, ', ' order by f.name)
  into mismatches
  from retained_trigger_function f
  where not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = f.name
      and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
  );
  if mismatches is not null then
    raise exception 'Reported trigger-function effective EXECUTE baseline differs: %', mismatches;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proacl is null
  ) then
    raise exception 'Every application public function must declare an explicit ACL';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join lateral pg_catalog.aclexplode(p.proacl) acl
    where n.nspname = 'public'
      and acl.grantee = 0
      and acl.privilege_type = 'EXECUTE'
      and p.proname not in (
        'assert_verified_competency_has_source',
        'validate_phase9_study_plan',
        'validate_phase9_study_plan_day'
      )
  ) then
    raise exception 'Application functions must explicitly revoke PUBLIC EXECUTE except approved trigger baselines';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_default_acl d
    cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
    where d.defaclrole = 'postgres'::regrole
      and d.defaclnamespace = 'public'::regnamespace
      and d.defaclobjtype in ('r', 'f', 'S')
      and acl.grantee in (
        0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole
      )
  ) then
    raise exception 'Explicit postgres/public schema defaults still grant API-role privileges';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_event_trigger t
    join pg_catalog.pg_proc p on p.oid = t.evtfoid
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where t.evtname = 'ensure_rls'
      and t.evtevent = 'ddl_command_end'
      and t.evtenabled = 'O'
      and n.nspname = 'public'
      and p.proname = 'rls_auto_enable'
  ) then
    raise exception 'The application RLS event trigger is missing or disabled';
  end if;
end;
$service_role_privilege_contract$;

select 'phase11_service_role_least_privilege=passed' as result;
rollback;
