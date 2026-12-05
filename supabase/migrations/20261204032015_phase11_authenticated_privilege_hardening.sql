-- Mirrors Testing migration 20261204031609 (phase11_authenticated_privilege_hardening).
-- Promoted locally after Testing validation; do not reapply remotely.
-- Revoke only the listed non-CRUD privileges and postgres's public-schema table defaults.
-- Other grants, service_role privileges, RLS policies, ownership, and global defaults are unchanged.

do $preflight$
declare
  table_name text;
  target_tables text[] := array[
    'ai_cache',
    'ai_generation_jobs',
    'ai_provider_usage',
    'ai_usage_logs',
    'generated_questions',
    'material_chunks',
    'material_sections',
    'materials',
    'review_session_sources',
    'review_sessions',
    'subjects',
    'topics',
    'user_material_tos_mappings'
  ];
begin
  if current_setting('server_version_num')::integer < 170000 then
    raise exception 'This migration includes the PostgreSQL 17 MAINTAIN privilege';
  end if;
  if to_regrole('authenticated') is null
    or to_regrole('postgres') is null
    or to_regrole('supabase_admin') is null then
    raise exception 'Expected Supabase database roles are missing';
  end if;

  foreach table_name in array target_tables loop
    if to_regclass(pg_catalog.format('public.%I', table_name)) is null then
      raise exception 'Expected application table public.% is missing', table_name;
    end if;
  end loop;

  if exists (
    select 1
    from pg_catalog.pg_default_acl defaults
    cross join lateral pg_catalog.aclexplode(defaults.defaclacl) acl
    where defaults.defaclrole = to_regrole('postgres')
      and defaults.defaclnamespace = 0
      and defaults.defaclobjtype = 'r'
      and acl.grantee = to_regrole('authenticated')
      and acl.privilege_type in ('MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE')
  ) then
    raise exception 'Unexpected global postgres table defaults require a separate reviewed correction';
  end if;
end;
$preflight$;

revoke maintain, references, trigger, truncate
on table
  public.ai_cache,
  public.ai_generation_jobs,
  public.ai_provider_usage,
  public.ai_usage_logs,
  public.generated_questions,
  public.material_chunks,
  public.material_sections,
  public.materials,
  public.review_session_sources,
  public.review_sessions,
  public.subjects,
  public.topics,
  public.user_material_tos_mappings
from authenticated;

alter default privileges for role postgres in schema public
  revoke maintain, references, trigger, truncate on tables from authenticated;