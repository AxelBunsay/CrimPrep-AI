\set ON_ERROR_STOP on

begin;

do $preconditions$
declare
  table_count integer;
begin
  select count(*) into table_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = any(array[
      'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_usage_logs',
      'generated_questions', 'material_chunks', 'material_sections', 'materials',
      'review_session_sources', 'review_sessions', 'subjects', 'topics',
      'user_material_tos_mappings'
    ]);

  if table_count <> 13 then
    raise exception 'Expected all 13 privilege-hardening target tables; found %', table_count;
  end if;
end;
$preconditions$;

create temporary table phase11_privilege_baseline on commit drop as
select
  c.relname as table_name,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT') as auth_insert,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_update,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE') as auth_delete,
  pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT') as service_select,
  pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT') as service_insert,
  pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE') as service_update,
  pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE') as service_delete
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = any(array[
    'ai_cache', 'ai_generation_jobs', 'ai_provider_usage', 'ai_usage_logs',
    'generated_questions', 'material_chunks', 'material_sections', 'materials',
    'review_session_sources', 'review_sessions', 'subjects', 'topics',
    'user_material_tos_mappings'
  ]);

create temporary table phase11_default_privilege_baseline on commit drop as
select
  owner.rolname as owner_name,
  coalesce(n.nspname, '') as schema_name,
  d.defaclobjtype::text as object_type,
  case when acl.grantee = 0 then 'PUBLIC' else grantee.rolname end as grantee_name,
  pg_catalog.pg_get_userbyid(acl.grantor) as grantor_name,
  acl.privilege_type::text as privilege_type,
  acl.is_grantable
from pg_catalog.pg_default_acl d
join pg_catalog.pg_roles owner on owner.oid = d.defaclrole
left join pg_catalog.pg_namespace n on n.oid = d.defaclnamespace
cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
left join pg_catalog.pg_roles grantee on grantee.oid = acl.grantee
where owner.rolname in ('postgres', 'supabase_admin')
;

\ir ../../supabase/migrations/20261204032015_phase11_authenticated_privilege_hardening.sql

create temporary table phase11_default_privilege_after on commit drop as
select
  owner.rolname as owner_name,
  coalesce(n.nspname, '') as schema_name,
  d.defaclobjtype::text as object_type,
  case when acl.grantee = 0 then 'PUBLIC' else grantee.rolname end as grantee_name,
  pg_catalog.pg_get_userbyid(acl.grantor) as grantor_name,
  acl.privilege_type::text as privilege_type,
  acl.is_grantable
from pg_catalog.pg_default_acl d
join pg_catalog.pg_roles owner on owner.oid = d.defaclrole
left join pg_catalog.pg_namespace n on n.oid = d.defaclnamespace
cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
left join pg_catalog.pg_roles grantee on grantee.oid = acl.grantee
where owner.rolname in ('postgres', 'supabase_admin');

do $assertions$
declare
begin
  if exists (
    select 1
    from phase11_privilege_baseline b
    join pg_catalog.pg_class c on c.relname = b.table_name
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    where b.auth_select is distinct from pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
       or b.auth_insert is distinct from pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT')
       or b.auth_update is distinct from pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE')
       or b.auth_delete is distinct from pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE')
       or b.service_select is distinct from pg_catalog.has_table_privilege('service_role', c.oid, 'SELECT')
       or b.service_insert is distinct from pg_catalog.has_table_privilege('service_role', c.oid, 'INSERT')
       or b.service_update is distinct from pg_catalog.has_table_privilege('service_role', c.oid, 'UPDATE')
       or b.service_delete is distinct from pg_catalog.has_table_privilege('service_role', c.oid, 'DELETE')
  ) then
    raise exception 'The migration changed legitimate CRUD or service_role privileges';
  end if;

  if exists (
    select 1
    from phase11_privilege_baseline b
    join pg_catalog.pg_class c on c.relname = b.table_name
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    where pg_catalog.has_table_privilege('authenticated', c.oid, 'MAINTAIN')
       or pg_catalog.has_table_privilege('authenticated', c.oid, 'REFERENCES')
       or pg_catalog.has_table_privilege('authenticated', c.oid, 'TRIGGER')
       or pg_catalog.has_table_privilege('authenticated', c.oid, 'TRUNCATE')
  ) then
    raise exception 'Authenticated retains an unnecessary privilege on a target table';
  end if;

  if exists (
    select owner_name, schema_name, object_type, grantee_name, grantor_name, privilege_type, is_grantable
    from phase11_default_privilege_baseline
    where not (
      owner_name = 'postgres'
      and schema_name = 'public'
      and object_type = 'r'
      and grantee_name = 'authenticated'
      and privilege_type in ('MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE')
    )
    except
    select owner_name, schema_name, object_type, grantee_name, grantor_name, privilege_type, is_grantable
    from phase11_default_privilege_after
  ) or exists (
    select owner_name, schema_name, object_type, grantee_name, grantor_name, privilege_type, is_grantable
    from phase11_default_privilege_after
    except
    select owner_name, schema_name, object_type, grantee_name, grantor_name, privilege_type, is_grantable
    from phase11_default_privilege_baseline
    where not (
      owner_name = 'postgres'
      and schema_name = 'public'
      and object_type = 'r'
      and grantee_name = 'authenticated'
      and privilege_type in ('MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE')
    )
  ) then
    raise exception 'The migration changed default privileges beyond the approved postgres public-schema revocations';
  end if;
end;
$assertions$;

select 'phase11_privilege_hardening=passed' as result;
rollback;
