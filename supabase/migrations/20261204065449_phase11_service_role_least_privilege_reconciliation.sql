-- Local promotion of the reviewed reconciliation; Testing counterpart:
-- 20261204064939 (phase11_service_role_least_privilege_reconciliation).
-- Grant/revoke behavior and postconditions are unchanged from the proposal.

do $phase11_privilege_preflight$
declare
  missing_tables integer;
  non_postgres_owned_tables integer;
  public_table_count integer;
  missing_functions integer;
  non_postgres_owned_functions integer;
begin
  if current_user <> 'postgres' then
    raise exception 'Run the reviewed reconciliation as the postgres object owner';
  end if;

  select count(*)
  into missing_tables
  from unnest(array[
    'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
    'ai_usage_logs', 'assessment_attempt_answer_keys', 'assessment_attempt_questions',
    'assessment_attempts', 'assessment_essay_evaluations', 'assessment_modes',
    'assessment_objective_scores', 'assessment_responses', 'assessment_summaries',
    'assessment_subject_summaries', 'assessment_timers', 'difficulty_preferences',
    'exam_blueprint_source_references', 'exam_blueprint_subjects', 'exam_blueprints',
    'exam_competencies', 'exam_competency_source_references', 'exam_source_references',
    'generated_question_answers', 'generated_questions', 'learning_events',
    'mastery_snapshots', 'material_chunks', 'material_sections', 'materials',
    'mistake_review_history', 'phase9_repetition_cycles', 'profiles',
    'review_session_sources', 'review_sessions', 'review_session_tos_subjects',
    'smart_review_recommendations', 'spaced_repetition_items', 'study_plan_days',
    'study_plans', 'subjects', 'topics', 'user_material_tos_mappings'
  ]) as expected(table_name)
  where not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = expected.table_name
      and c.relkind in ('r', 'p')
  );
  if missing_tables <> 0 then
    raise exception 'Expected all 42 public application tables; missing %', missing_tables;
  end if;

  select count(*)
  into public_table_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p');
  if public_table_count <> 42 then
    raise exception 'Expected exactly 42 public application tables; found %', public_table_count;
  end if;

  select count(*)
  into non_postgres_owned_tables
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = any(array[
      'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
      'ai_usage_logs', 'assessment_attempt_answer_keys', 'assessment_attempt_questions',
      'assessment_attempts', 'assessment_essay_evaluations', 'assessment_modes',
      'assessment_objective_scores', 'assessment_responses', 'assessment_summaries',
      'assessment_subject_summaries', 'assessment_timers', 'difficulty_preferences',
      'exam_blueprint_source_references', 'exam_blueprint_subjects', 'exam_blueprints',
      'exam_competencies', 'exam_competency_source_references', 'exam_source_references',
      'generated_question_answers', 'generated_questions', 'learning_events',
      'mastery_snapshots', 'material_chunks', 'material_sections', 'materials',
      'mistake_review_history', 'phase9_repetition_cycles', 'profiles',
      'review_session_sources', 'review_sessions', 'review_session_tos_subjects',
      'smart_review_recommendations', 'spaced_repetition_items', 'study_plan_days',
      'study_plans', 'subjects', 'topics', 'user_material_tos_mappings'
    ])
    and c.relowner <> 'postgres'::regrole;
  if non_postgres_owned_tables <> 0 then
    raise exception 'Refusing to reconcile public application tables not owned by postgres';
  end if;

  select count(*)
  into missing_functions
  from unnest(array[
    'public.assert_active_blueprint_has_weight_total()',
    'public.assert_active_blueprint_weights()',
    'public.assign_tos_generated_question_reference()',
    'public.finalize_assessment_attempt(uuid,uuid,text,boolean)',
    'public.handle_new_user()',
    'public.invalidate_ai_cache_for_owner()',
    'public.normalize_assessment_text(text)',
    'public.refresh_assessment_summary(uuid,uuid)',
    'public.rls_auto_enable()',
    'public.score_assessment_objective(text,jsonb,jsonb)',
    'public.set_profiles_updated_at()',
    'public.validate_ai_question_relations()'
  ]) as expected(signature)
  where pg_catalog.to_regprocedure(expected.signature) is null;
  if missing_functions <> 0 then
    raise exception 'Expected all 12 reviewed internal function identities; missing %', missing_functions;
  end if;

  select count(*)
  into non_postgres_owned_functions
  from unnest(array[
    'public.assert_active_blueprint_has_weight_total()',
    'public.assert_active_blueprint_weights()',
    'public.assign_tos_generated_question_reference()',
    'public.finalize_assessment_attempt(uuid,uuid,text,boolean)',
    'public.handle_new_user()',
    'public.invalidate_ai_cache_for_owner()',
    'public.normalize_assessment_text(text)',
    'public.refresh_assessment_summary(uuid,uuid)',
    'public.rls_auto_enable()',
    'public.score_assessment_objective(text,jsonb,jsonb)',
    'public.set_profiles_updated_at()',
    'public.validate_ai_question_relations()'
  ]) as expected(signature)
  join pg_catalog.pg_proc p on p.oid = pg_catalog.to_regprocedure(expected.signature)
  where p.proowner <> 'postgres'::regrole;
  if non_postgres_owned_functions <> 0 then
    raise exception 'Refusing to reconcile functions not owned by postgres';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_default_acl d
    cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
    where d.defaclrole = 'postgres'::regrole
      and d.defaclnamespace = 0
      and d.defaclobjtype in ('r', 'f', 'S')
      and acl.grantee in (
        0,
        'anon'::regrole,
        'authenticated'::regrole,
        'service_role'::regrole
      )
  ) then
    raise exception 'Explicit global postgres defaults grant PUBLIC/API roles; schema-scoped revocation cannot remove them';
  end if;
end;
$phase11_privilege_preflight$;

-- Reset effective service-role access across all 42 public application tables.
-- This covers the 22 all-privilege tables, the six PRC-reference SELECT tables,
-- and the 14 previously detailed tables, including reported column grants.
do $phase11_revoke_service_role_table_acl$
declare
  table_name text;
  column_list text;
begin
  for table_name in
    select unnest(array[
      'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_quota_config',
      'ai_usage_logs', 'assessment_attempt_answer_keys', 'assessment_attempt_questions',
      'assessment_attempts', 'assessment_essay_evaluations', 'assessment_modes',
      'assessment_objective_scores', 'assessment_responses', 'assessment_summaries',
      'assessment_subject_summaries', 'assessment_timers', 'difficulty_preferences',
      'exam_blueprint_source_references', 'exam_blueprint_subjects', 'exam_blueprints',
      'exam_competencies', 'exam_competency_source_references', 'exam_source_references',
      'generated_question_answers', 'generated_questions', 'learning_events',
      'mastery_snapshots', 'material_chunks', 'material_sections', 'materials',
      'mistake_review_history', 'phase9_repetition_cycles', 'profiles',
      'review_session_sources', 'review_sessions', 'review_session_tos_subjects',
      'smart_review_recommendations', 'spaced_repetition_items', 'study_plan_days',
      'study_plans', 'subjects', 'topics', 'user_material_tos_mappings'
    ])
  loop
    execute pg_catalog.format(
      'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM service_role',
      table_name
    );

    select string_agg(pg_catalog.quote_ident(a.attname), ', ' order by a.attnum)
    into column_list
    from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass(pg_catalog.format('public.%I', table_name))
      and a.attnum > 0
      and not a.attisdropped;
    if column_list is not null then
      execute pg_catalog.format(
        'REVOKE ALL PRIVILEGES (%s) ON TABLE public.%I FROM service_role',
        column_list,
        table_name
      );
    end if;
  end loop;
end;
$phase11_revoke_service_role_table_acl$;

-- Only direct server-client operations remain. Fixture administration is not
-- granted to the runtime role.
grant select on table
  public.assessment_attempt_questions,
  public.assessment_essay_evaluations,
  public.assessment_responses,
  public.assessment_attempt_answer_keys,
  public.assessment_attempts,
  public.assessment_objective_scores,
  public.learning_events,
  public.assessment_subject_summaries
to service_role;
grant select, insert, update on table public.difficulty_preferences to service_role;
grant insert on table public.mastery_snapshots to service_role;
-- The ignore-duplicates upsert uses only id as its conflict arbiter.
grant select (id) on table public.mastery_snapshots to service_role;
grant insert on table public.review_session_tos_subjects to service_role;

-- These helpers are called by SECURITY DEFINER RPCs, triggers, or the event
-- trigger; callers use the postgres-owned execution context, not direct RPC ACLs.
revoke execute on function public.assert_active_blueprint_has_weight_total()
  from service_role;
revoke execute on function public.assert_active_blueprint_weights()
  from service_role;
revoke execute on function public.assign_tos_generated_question_reference()
  from service_role;
revoke execute on function public.finalize_assessment_attempt(uuid, uuid, text, boolean)
  from service_role;
revoke execute on function public.handle_new_user()
  from service_role;
revoke execute on function public.invalidate_ai_cache_for_owner()
  from service_role;
revoke execute on function public.normalize_assessment_text(text)
  from service_role;
revoke execute on function public.refresh_assessment_summary(uuid, uuid)
  from service_role;
revoke execute on function public.rls_auto_enable()
  from service_role;
revoke execute on function public.score_assessment_objective(text, jsonb, jsonb)
  from service_role;
revoke execute on function public.set_profiles_updated_at()
  from service_role;
revoke execute on function public.validate_ai_question_relations()
  from service_role;

-- Future public tables/sequences and explicit API-role grants on functions
-- receive no schema-scoped API privileges by default. Functions still inherit
-- PostgreSQL's global implicit PUBLIC EXECUTE unless each migration revokes it.
-- Existing runtime RPCs retain their explicit grants; direct table access must
-- be granted explicitly by the owning migration.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;
-- Schema-scoped REVOKE cannot remove PostgreSQL's implicit global PUBLIC
-- EXECUTE default. Do not change global defaults here. Every application
-- function migration must explicitly revoke PUBLIC/API roles, then grant only
-- the intended callers.
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated, service_role;

-- PostgreSQL rejects this ON CONFLICT upsert with column-only SELECT grants;
-- the disposable-local probe confirmed table-level SELECT is required.
grant select, insert, update on table public.spaced_repetition_items to service_role;

do $phase11_privilege_postconditions$
declare
  table_privilege_mismatches text;
  column_privilege_mismatches text;
  unexpected_internal_execute integer;
  missing_rpc_execute integer;
  trigger_execute_differences integer;
  remaining_api_defaults integer;
begin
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
  into table_privilege_mismatches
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
  if table_privilege_mismatches is not null then
    raise exception 'service_role direct table privilege matrix differs: %', table_privilege_mismatches;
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
  into column_privilege_mismatches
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
  if column_privilege_mismatches is not null then
    raise exception 'service_role effective column privilege matrix differs: %', column_privilege_mismatches;
  end if;
  if not pg_catalog.has_column_privilege(
    'service_role', 'public.mastery_snapshots', 'id', 'SELECT'
  ) then
    raise exception 'service_role lacks the id-only SELECT required by the mastery snapshot upsert';
  end if;

  select count(*)
  into unexpected_internal_execute
  from unnest(array[
    'public.assert_active_blueprint_has_weight_total()',
    'public.assert_active_blueprint_weights()',
    'public.assign_tos_generated_question_reference()',
    'public.finalize_assessment_attempt(uuid,uuid,text,boolean)',
    'public.handle_new_user()',
    'public.invalidate_ai_cache_for_owner()',
    'public.normalize_assessment_text(text)',
    'public.refresh_assessment_summary(uuid,uuid)',
    'public.rls_auto_enable()',
    'public.score_assessment_objective(text,jsonb,jsonb)',
    'public.set_profiles_updated_at()',
    'public.validate_ai_question_relations()'
  ]) as expected(signature)
  where pg_catalog.has_function_privilege(
    'service_role',
    pg_catalog.to_regprocedure(expected.signature),
    'EXECUTE'
  );
  if unexpected_internal_execute <> 0 then
    raise exception 'service_role retains EXECUTE on % internal functions', unexpected_internal_execute;
  end if;

  with required_rpc(name) as (
    values
      ('create_ai_generation_job'), ('reserve_ai_quota'), ('update_ai_generation_status'),
      ('record_ai_provider_attempt'), ('finalize_ai_generation'), ('store_ai_cache'),
      ('settle_ai_usage'), ('start_assessment_attempt'), ('save_assessment_response'),
      ('submit_assessment_attempt'), ('save_assessment_essay_evaluation'),
      ('record_mistake_review'), ('authorize_phase9_repetition'),
      ('complete_phase9_repetition'), ('save_phase9_study_plan'),
      ('reschedule_phase9_study_day'), ('record_phase9_objective_event'),
      ('refresh_phase9_smart_review')
  )
  select count(*)
  into missing_rpc_execute
  from required_rpc r
  where not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = r.name
      and pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
      and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      and not pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
  );
  if missing_rpc_execute <> 0 then
    raise exception 'Required service-role RPC grants differ for % RPCs', missing_rpc_execute;
  end if;

  select count(*)
  into trigger_execute_differences
  from unnest(array[
    'public.assert_verified_competency_has_source()',
    'public.validate_phase9_study_plan()',
    'public.validate_phase9_study_plan_day()'
  ]) as expected(signature)
  where pg_catalog.to_regprocedure(expected.signature) is null
     or not pg_catalog.has_function_privilege(
       'anon', pg_catalog.to_regprocedure(expected.signature), 'EXECUTE'
     )
     or not pg_catalog.has_function_privilege(
       'authenticated', pg_catalog.to_regprocedure(expected.signature), 'EXECUTE'
     )
     or not pg_catalog.has_function_privilege(
       'service_role', pg_catalog.to_regprocedure(expected.signature), 'EXECUTE'
     );
  if trigger_execute_differences <> 0 then
    raise exception 'The three reported trigger-function effective EXECUTE baselines changed';
  end if;

  select count(*)
  into remaining_api_defaults
  from pg_catalog.pg_default_acl d
  cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
  where d.defaclrole = 'postgres'::regrole
    and d.defaclnamespace = 'public'::regnamespace
    and d.defaclobjtype in ('r', 'f', 'S')
    and acl.grantee in (
      0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole
    );
  if remaining_api_defaults <> 0 then
    raise exception 'PostgreSQL public defaults still grant API-role privileges (% entries)', remaining_api_defaults;
  end if;
end;
$phase11_privilege_postconditions$;
