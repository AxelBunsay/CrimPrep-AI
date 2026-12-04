import { TESTING_ADMIN_DATABASE_ROLE, TESTING_MIGRATION_VERSION } from "./testing-admin-contract.ts";

const tableContracts = [
  ["ai_cache", false, false, false, false],
  ["ai_generation_jobs", false, false, false, false],
  ["ai_provider_usage", false, false, false, false],
  ["ai_quota_config", false, false, false, false],
  ["ai_usage_logs", false, false, false, false],
  ["assessment_attempt_answer_keys", true, false, false, false],
  ["assessment_attempt_questions", true, false, false, false],
  ["assessment_attempts", true, false, false, false],
  ["assessment_essay_evaluations", true, false, false, false],
  ["assessment_modes", false, false, false, false],
  ["assessment_objective_scores", true, false, false, false],
  ["assessment_responses", true, false, false, false],
  ["assessment_summaries", false, false, false, false],
  ["assessment_subject_summaries", true, false, false, false],
  ["assessment_timers", false, false, false, false],
  ["difficulty_preferences", true, true, true, false],
  ["exam_blueprint_source_references", false, false, false, false],
  ["exam_blueprint_subjects", false, false, false, false],
  ["exam_blueprints", false, false, false, false],
  ["exam_competencies", false, false, false, false],
  ["exam_competency_source_references", false, false, false, false],
  ["exam_source_references", false, false, false, false],
  ["generated_question_answers", false, false, false, false],
  ["generated_questions", false, false, false, false],
  ["learning_events", true, false, false, false],
  ["mastery_snapshots", false, true, false, false],
  ["material_chunks", false, false, false, false],
  ["material_sections", false, false, false, false],
  ["materials", false, false, false, false],
  ["mistake_review_history", false, false, false, false],
  ["phase9_repetition_cycles", false, false, false, false],
  ["profiles", false, false, false, false],
  ["review_session_sources", false, false, false, false],
  ["review_sessions", false, false, false, false],
  ["review_session_tos_subjects", false, true, false, false],
  ["smart_review_recommendations", false, false, false, false],
  ["spaced_repetition_items", true, true, true, false],
  ["study_plan_days", false, false, false, false],
  ["study_plans", false, false, false, false],
  ["subjects", false, false, false, false],
  ["topics", false, false, false, false],
  ["user_material_tos_mappings", false, false, false, false],
] as const;

const runtimeRpcs = [
  "create_ai_generation_job",
  "reserve_ai_quota",
  "update_ai_generation_status",
  "record_ai_provider_attempt",
  "finalize_ai_generation",
  "store_ai_cache",
  "settle_ai_usage",
  "start_assessment_attempt",
  "save_assessment_response",
  "submit_assessment_attempt",
  "save_assessment_essay_evaluation",
  "record_mistake_review",
  "authorize_phase9_repetition",
  "complete_phase9_repetition",
  "save_phase9_study_plan",
  "reschedule_phase9_study_day",
  "record_phase9_objective_event",
  "refresh_phase9_smart_review",
] as const;

const internalFunctions = [
  "assert_active_blueprint_has_weight_total",
  "assert_active_blueprint_weights",
  "assign_tos_generated_question_reference",
  "finalize_assessment_attempt",
  "handle_new_user",
  "invalidate_ai_cache_for_owner",
  "normalize_assessment_text",
  "refresh_assessment_summary",
  "rls_auto_enable",
  "score_assessment_objective",
  "set_profiles_updated_at",
  "validate_ai_question_relations",
] as const;
const retainedTriggerFunctions = [
  "assert_verified_competency_has_source",
  "validate_phase9_study_plan",
  "validate_phase9_study_plan_day",
] as const;

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function valuesSql(rows: readonly (readonly unknown[])[]): string {
  return rows.map((row) => `(${row.map((value) =>
    typeof value === "boolean" ? String(value) : sqlLiteral(String(value)),
  ).join(", ")})`).join(", ");
}

export function testingAclPreflightSql(): string {
  const expectedTables = valuesSql(tableContracts);
  const expectedRpcs = runtimeRpcs.map(sqlLiteral).join(", ");
  const expectedInternal = internalFunctions.map(sqlLiteral).join(", ");
  const expectedTriggers = retainedTriggerFunctions.map(sqlLiteral).join(", ");
  return `
    with expected(table_name, can_select, can_insert, can_update, can_delete) as (
      values ${expectedTables}
    ),
    table_mismatches as (
      select e.table_name
      from expected e
      left join pg_catalog.pg_class c
        on c.relname = e.table_name and c.relnamespace = 'public'::regnamespace
      where c.oid is null
        or pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT') is distinct from e.can_select
        or pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT') is distinct from e.can_insert
        or pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE') is distinct from e.can_update
        or pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE') is distinct from e.can_delete
        or pg_catalog.has_table_privilege('service_role', c.oid, 'TRUNCATE')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'REFERENCES')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'TRIGGER')
        or pg_catalog.has_table_privilege('service_role', c.oid, 'MAINTAIN')
      union all
      select c.relname
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and not exists (select 1 from expected e where e.table_name = c.relname)
    ),
    column_mismatches as (
      select c.relname, a.attname
      from expected e
      join pg_catalog.pg_class c on c.relname = e.table_name
      join pg_catalog.pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace
        and a.attnum > 0 and not a.attisdropped
        and (
          pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'SELECT')
            is distinct from (e.can_select or (e.table_name = 'mastery_snapshots' and a.attname = 'id'))
          or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'INSERT')
            is distinct from e.can_insert
          or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'UPDATE')
            is distinct from e.can_update
          or pg_catalog.has_column_privilege('service_role', c.oid, a.attname, 'REFERENCES')
        )
    ),
    rpc_mismatches as (
      select r.name
      from unnest(array[${expectedRpcs}]::text[]) r(name)
      where not exists (
        select 1 from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = r.name
      ) or exists (
        select 1 from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = r.name
          and (
            not pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
            or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
            or pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
          )
      )
    ),
    internal_function_mismatches as (
      select f.name
      from unnest(array[${expectedInternal}]::text[]) f(name)
      where not exists (
        select 1 from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = f.name
      ) or exists (
        select 1 from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = f.name
          and (
            pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
            or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
            or pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
          )
      ),
      trigger_function_mismatches as (
          select f.name
          from unnest(array[${expectedTriggers}]::text[]) f(name)
          where not exists (
            select 1 from pg_catalog.pg_proc p
            join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = f.name and p.proacl is null
              and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
              and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
              and pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
          )
      )
    )
    select pg_catalog.json_build_object(
      'table_count', (
        select count(*) from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p')
      ),
      'rls_table_count', (
        select count(*) from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
      ),
      'table_mismatches', (select count(*) from table_mismatches),
      'column_mismatches', (select count(*) from column_mismatches),
      'runtime_rpc_count', (
        select count(distinct p.proname) from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = any(array[${expectedRpcs}]::text[])
      ),
      'runtime_rpc_mismatches', (select count(*) from rpc_mismatches),
      'internal_function_mismatches', (select count(*) from internal_function_mismatches),
      'trigger_function_mismatches', (select count(*) from trigger_function_mismatches),
      'missing_explicit_function_acls', (
        select count(*) from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proacl is null
          and p.proname <> all(array[${expectedTriggers}]::text[])
      ),
      'admin_role_is_scoped', (
        select r.rolname = ${sqlLiteral(TESTING_ADMIN_DATABASE_ROLE)}
          and not r.rolsuper and not r.rolcreatedb and not r.rolcreaterole
          and r.rolbypassrls and r.rolcanlogin and not r.rolinherit and not r.rolreplication
          and not pg_catalog.has_database_privilege(r.rolname, current_database(), 'CREATE')
          and not pg_catalog.has_schema_privilege(r.rolname, 'public', 'CREATE')
          and not exists (
            select 1 from pg_catalog.pg_auth_members m where m.member = r.oid
          )
        from pg_catalog.pg_roles r where r.rolname = current_user
      ),
      'migration_count', (select count(*) from supabase_migrations.schema_migrations),
      'has_target_migration', exists (
        select 1 from supabase_migrations.schema_migrations where version = ${sqlLiteral(TESTING_MIGRATION_VERSION)}
      ),
      'global_api_defaults', (
        select count(*) from pg_catalog.pg_default_acl d
        cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
        where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
          and d.defaclobjtype in ('r', 'f', 'S')
          and acl.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      ),
      'scoped_api_defaults', (
        select count(*) from pg_catalog.pg_default_acl d
        cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
        where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace
          and d.defaclobjtype in ('r', 'f', 'S')
          and acl.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      ),
      'implicit_public_function_execute', exists (
        select 1 from pg_catalog.aclexplode(coalesce(
          (select d.defaclacl from pg_catalog.pg_default_acl d
           where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
             and d.defaclobjtype = 'f'),
          pg_catalog.acldefault('f', 'postgres'::regrole)
        )) acl
        where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
      ),
      'quota', (
        select pg_catalog.json_build_object(
          'id', q.id, 'app_limit', q.app_limit, 'user_limit', q.user_limit,
          'window_minutes', q.window_minutes,
          'reservation_timeout_minutes', q.reservation_timeout_minutes,
          'updated_at', q.updated_at
        )
        from public.ai_quota_config q where q.id = true
      )
    )::text;
  `;
}

export type TestingAclPreflight = {
  table_count: number;
  rls_table_count: number;
  table_mismatches: number;
  column_mismatches: number;
  runtime_rpc_count: number;
  runtime_rpc_mismatches: number;
  internal_function_mismatches: number;
  trigger_function_mismatches: number;
  missing_explicit_function_acls: number;
  admin_role_is_scoped: boolean;
  migration_count: number;
  has_target_migration: boolean;
  global_api_defaults: number;
  scoped_api_defaults: number;
  implicit_public_function_execute: boolean;
  quota: unknown;
};

export function assertTestingAclPreflight(value: TestingAclPreflight): void {
  if (value.table_count !== 42
    || value.rls_table_count !== 42
    || value.table_mismatches !== 0
    || value.column_mismatches !== 0
    || value.runtime_rpc_count !== 18
    || value.runtime_rpc_mismatches !== 0
    || value.internal_function_mismatches !== 0
    || value.trigger_function_mismatches !== 0
    || value.missing_explicit_function_acls !== 0
    || value.admin_role_is_scoped !== true
    || value.migration_count !== 15
    || !value.has_target_migration
    || value.global_api_defaults !== 0
    || value.scoped_api_defaults !== 0
    || value.implicit_public_function_execute !== true) {
    throw new Error("Testing preflight did not match the reviewed 42-table, runtime RPC, migration, and default-ACL contract.");
  }
}
