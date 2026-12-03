-- Run only in the isolated CrimPrep-AI-Testing project after review and application
-- of migration 202612030002_prc_tos.sql. All fixture writes roll back.
begin;

create temporary table phase75_assertions (
  name text primary key,
  passed boolean not null default true
);

create or replace function pg_temp.assert_true(p_name text, p_condition boolean)
returns void
language plpgsql
security definer
set search_path = pg_temp
as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_name; end if;
  insert into phase75_assertions(name) values (p_name) on conflict (name) do update set passed = true;
end;
$$;

select pg_temp.assert_true('one active PRC LEC blueprint version',
  (select count(*) = 1 from public.exam_blueprints where blueprint_code = 'PRC_LEC' and status = 'active'));
select pg_temp.assert_true('six official subject areas total 100 percent',
  (select count(*) = 6 and sum(weight_percentage) = 100
   from public.exam_blueprint_subjects s join public.exam_blueprints b on b.id = s.blueprint_id
   where b.blueprint_code = 'PRC_LEC' and b.status = 'active'));
select pg_temp.assert_true('verified weights cite the official PRC advisory',
  exists (
    select 1 from public.exam_blueprint_source_references l
    join public.exam_source_references r on r.id = l.source_reference_id
    where r.reference_code = 'prc-lec-advisory-2025-07-30'
      and r.verification_status = 'verified'
      and r.source_url like 'https://www.prc.gov.ph/article/%'
  ));
select pg_temp.assert_true('user-cited resolutions remain explicitly unverified',
  (select count(*) = 2 from public.exam_source_references
   where reference_code in ('prc-resolution-02-2024-user-cited', 'prc-resolution-06-2025-user-cited')
     and verification_status = 'unverified'));

select pg_temp.assert_true('reference tables have RLS enabled',
  (select count(*) = 6 from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in (
     'exam_blueprints', 'exam_blueprint_subjects', 'exam_source_references',
     'exam_blueprint_source_references', 'exam_competencies', 'exam_competency_source_references'
   ) and c.relrowsecurity));
select pg_temp.assert_true('authenticated role cannot mutate official reference tables',
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('exam_blueprints', 'exam_blueprint_subjects', 'exam_source_references', 'exam_competencies')
      and grantee = 'authenticated'
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
  ));
select pg_temp.assert_true('verified competencies have at least one verified source',
  not exists (
    select 1 from public.exam_competencies c
    where c.verification_status = 'verified'
      and not exists (
        select 1 from public.exam_competency_source_references l
        join public.exam_source_references r on r.id = l.source_reference_id
        where l.competency_id = c.id and r.verification_status = 'verified'
      )
  ));
select pg_temp.assert_true('material mappings use owner RLS',
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_material_tos_mappings'
      and qual like '%auth.uid%' and with_check like '%auth.uid%'
  ));
select pg_temp.assert_true('review TOS allocations are owner RLS protected',
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'review_session_tos_subjects'
      and cmd = 'SELECT' and qual like '%auth.uid%'
  ));
select pg_temp.assert_true('authenticated role cannot mutate stored TOS allocations',
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'review_session_tos_subjects'
      and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
  ));
select pg_temp.assert_true('generated questions have normalized subject and competency references',
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'generated_questions' and column_name = 'blueprint_subject_id')
  and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'generated_questions' and column_name = 'competency_id'));
select pg_temp.assert_true('TOS question trigger is security definer and checks mapped source material',
  (select p.prosecdef and pg_get_functiondef(p.oid) like '%source outside its mapped subject area%'
   from pg_proc p where p.oid = 'public.assign_tos_generated_question_reference()'::regprocedure));
select pg_temp.assert_true('protected answer table remains inaccessible to authenticated users',
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'generated_question_answers'
      and grantee = 'authenticated' and privilege_type = 'SELECT'
  ));

do $$
declare
  owner_a uuid;
  owner_b uuid;
  blueprint uuid;
  area uuid;
  study_subject uuid;
  study_material uuid;
  mapping uuid;
begin
  select id into owner_a from auth.users where lower(email) = 'owner-a@example.test';
  select id into owner_b from auth.users where lower(email) = 'owner-b@example.test';
  select id into blueprint from public.exam_blueprints where blueprint_code = 'PRC_LEC' and status = 'active';
  select id into area from public.exam_blueprint_subjects where blueprint_id = blueprint order by sort_order limit 1;
  if owner_a is null or owner_b is null then raise exception 'Synthetic owner A/B test accounts are required'; end if;

  insert into public.subjects(owner_id, name) values (owner_a, 'phase75-rls-fixture-' || gen_random_uuid()) returning id into study_subject;
  insert into public.materials(owner_id, subject_id, title, material_type, processing_status)
  values (owner_a, study_subject, 'phase75-rls-fixture-' || gen_random_uuid(), 'text', 'ready') returning id into study_material;
  insert into public.user_material_tos_mappings(owner_id, material_id, blueprint_id, blueprint_subject_id)
  values (owner_a, study_material, blueprint, area) returning id into mapping;

  perform set_config('request.jwt.claim.sub', owner_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
  perform pg_temp.assert_true('owner A can read own TOS mapping',
    exists (select 1 from public.user_material_tos_mappings where id = mapping));
  perform pg_temp.assert_true('authenticated users can read published PRC sources',
    exists (select 1 from public.exam_source_references
            where reference_code = 'prc-lec-advisory-2025-07-30'));
  reset role;

  perform set_config('request.jwt.claim.sub', owner_b::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
  perform pg_temp.assert_true('owner B cannot read owner A TOS mapping',
    not exists (select 1 from public.user_material_tos_mappings where id = mapping));
  reset role;
end;
$$;

select name, passed from phase75_assertions order by name;
rollback;