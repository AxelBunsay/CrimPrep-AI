-- Rollback-only validation for the Phase 10 privilege and Storage migrations.
-- The statements below intentionally mirror 202612040003 and 202612040004.
begin;

do $$
declare
  function_oid oid;
  function_owner name;
  function_security_definer boolean;
  function_is_event_trigger boolean;
  function_config text[];
  bucket_exists boolean;
  bucket_is_private boolean;
begin
  function_oid := to_regprocedure('public.rls_auto_enable()');
  if function_oid is null then
    raise exception 'Phase 10 check 1 failed: public.rls_auto_enable() is missing';
  end if;

  select pg_get_userbyid(p.proowner),
         p.prosecdef,
         p.prorettype = 'pg_catalog.event_trigger'::regtype,
         p.proconfig
    into function_owner, function_security_definer, function_is_event_trigger, function_config
  from pg_proc p
  where p.oid = function_oid;

  if function_owner <> 'postgres'
     or function_security_definer is distinct from true
     or function_is_event_trigger is distinct from true
     or not coalesce(function_config @> array['search_path=pg_catalog'], false) then
    raise exception 'Phase 10 check 1 failed: event-trigger function owner, kind, security mode, or search_path changed';
  end if;

  if not exists (
    select 1
    from pg_event_trigger e
    where e.evtname = 'ensure_rls'
      and e.evtfoid = function_oid
      and e.evtenabled in ('O', 'A')
  ) then
    raise exception 'Phase 10 check 2 failed: active ensure_rls event trigger is missing or changed';
  end if;

  if not has_function_privilege('anon', function_oid, 'EXECUTE')
     or not has_function_privilege('authenticated', function_oid, 'EXECUTE') then
    raise exception 'Phase 10 check 3 failed: expected existing anon/authenticated EXECUTE grants were not found';
  end if;

  select b.public is false
    into bucket_is_private
  from storage.buckets b
  where b.id = 'review-materials';
  bucket_exists := found;
  if not bucket_exists or bucket_is_private is distinct from true then
    raise exception 'Phase 10 check 4 failed: expected existing private review-materials bucket';
  end if;
  if not exists (
    select 1 from storage.buckets b
    where b.id = 'review-materials'
      and b.file_size_limit is null
      and b.allowed_mime_types is null
  ) then
    raise exception 'Phase 10 check 5 failed: expected Storage limits to be unset before the proposed migration';
  end if;

  if (
    select count(*)
    from pg_policies p
    where p.schemaname = 'storage'
      and p.tablename = 'objects'
      and p.policyname in (
        'owner read review files',
        'owner upload review files',
        'owner update review files',
        'owner delete review files'
      )
  ) <> 4 then
    raise exception 'Phase 10 check 6 failed: expected all four owner Storage policies before migration';
  end if;
end
$$;

revoke execute on function public.rls_auto_enable()
from public, anon, authenticated;

update storage.buckets
set public = false,
    file_size_limit = 20 * 1024 * 1024,
    allowed_mime_types = array['application/pdf']
where id = 'review-materials';

do $$
declare
  function_oid oid := to_regprocedure('public.rls_auto_enable()');
  trigger_enabled char;
  table_name text;
  probe_table_name text;
  relation_oid oid;
  rls_enabled boolean;
  policy_count bigint;
  role_name text;
  privilege_name text;
  column_privilege_name text;
  protected_tables text[] := array[
    'ai_quota_config',
    'assessment_attempt_answer_keys',
    'generated_question_answers'
  ];
begin
  if has_function_privilege('anon', function_oid, 'EXECUTE')
     or has_function_privilege('authenticated', function_oid, 'EXECUTE')
     or not has_function_privilege('postgres', function_oid, 'EXECUTE') then
    raise exception 'Phase 10 check 6 failed: anon/authenticated EXECUTE remained or postgres lost owner access';
  end if;

  select e.evtenabled into trigger_enabled
  from pg_event_trigger e
  where e.evtname = 'ensure_rls'
    and e.evtfoid = function_oid;
  if trigger_enabled is null or trigger_enabled not in ('O', 'A') then
    raise exception 'Phase 10 check 7 failed: ensure_rls did not remain active after revoking direct EXECUTE grants';
  end if;

  if not has_schema_privilege(current_user, 'public', 'CREATE') then
    raise exception 'Run rollback-only event-trigger validation as a role with CREATE on public';
  end if;

  probe_table_name := 'phase10_rls_probe_' || substr(md5(clock_timestamp()::text || random()::text), 1, 16);
  execute format('create table public.%I (id bigint)', probe_table_name);
  select c.relrowsecurity into rls_enabled
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = probe_table_name;
  if rls_enabled is distinct from true then
    raise exception 'Phase 10 check 8 failed: ensure_rls did not enable RLS on a new public table';
  end if;

  if not exists (
    select 1
    from storage.buckets b
    where b.id = 'review-materials'
      and b.public = false
      and b.file_size_limit = 20 * 1024 * 1024
      and b.allowed_mime_types = array['application/pdf']::text[]
  ) then
    raise exception 'Phase 10 check 10 failed: Storage bucket constraints differ from the reviewed migration';
  end if;

  if not exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'owner read review files' and p.cmd = 'SELECT'
    and p.roles = array['authenticated']::name[]
    and p.qual like '%auth.uid%'
      and p.qual like '%review-materials%' and p.qual like '%foldername%'
  ) or not exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'owner upload review files' and p.cmd = 'INSERT'
    and p.roles = array['authenticated']::name[]
    and p.with_check like '%auth.uid%'
      and p.with_check like '%review-materials%' and p.with_check like '%foldername%'
  ) or not exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'owner update review files' and p.cmd = 'UPDATE'
    and p.roles = array['authenticated']::name[]
    and p.qual like '%auth.uid%' and p.qual like '%review-materials%' and p.qual like '%foldername%'
    and p.with_check like '%auth.uid%' and p.with_check like '%review-materials%' and p.with_check like '%foldername%'
  ) or not exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'owner delete review files' and p.cmd = 'DELETE'
    and p.roles = array['authenticated']::name[]
    and p.qual like '%auth.uid%'
      and p.qual like '%review-materials%' and p.qual like '%foldername%'
  ) then
    raise exception 'Phase 10 check 11 failed: owner-scoped Storage policies changed';
  end if;

  foreach table_name in array protected_tables loop
    select c.oid, c.relrowsecurity
      into relation_oid, rls_enabled
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = table_name;
    if not found or rls_enabled is distinct from true then
      raise exception 'Phase 10 check 12 failed: protected table % is missing or has RLS disabled', table_name;
    end if;

    select count(*) into policy_count
    from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = table_name;
    if policy_count <> 0 then
      raise exception 'Phase 10 check 13 failed: protected table % unexpectedly has an RLS policy', table_name;
    end if;

    foreach role_name in array array['anon', 'authenticated'] loop
      foreach privilege_name in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
        if has_table_privilege(role_name, relation_oid, privilege_name) then
          raise exception 'Phase 10 check 14 failed: role % has % on protected table %', role_name, privilege_name, table_name;
        end if;
      end loop;

      foreach column_privilege_name in array array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'] loop
        if has_any_column_privilege(role_name, relation_oid, column_privilege_name) then
          raise exception 'Phase 10 check 15 failed: role % has column-level % on protected table %', role_name, column_privilege_name, table_name;
        end if;
      end loop;
    end loop;
  end loop;
end
$$;

rollback;
