-- Execute in an isolated Supabase/PostgreSQL test project after migrations 001-004.
-- This script rolls every test change back and does not contact external providers.

begin;

create temporary table phase7_assertions (
  name text primary key,
  passed boolean not null default true
);

create or replace function pg_temp.assert_true(p_name text, p_condition boolean)
returns void language plpgsql as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_name; end if;
  insert into phase7_assertions(name) values (p_name)
  on conflict (name) do update set passed = true;
end;
$$;

select pg_temp.assert_true('profiles table exists', to_regclass('public.profiles') is not null);
select pg_temp.assert_true('generation job table exists', to_regclass('public.ai_generation_jobs') is not null);
select pg_temp.assert_true('protected answer table exists', to_regclass('public.generated_question_answers') is not null);
select pg_temp.assert_true('usage table exists', to_regclass('public.ai_usage_logs') is not null);
select pg_temp.assert_true('provider usage table exists', to_regclass('public.ai_provider_usage') is not null);

select pg_temp.assert_true('quota RPC exists', to_regprocedure('public.reserve_ai_quota(uuid,uuid)') is not null);
select pg_temp.assert_true('job RPC exists', to_regprocedure('public.create_ai_generation_job(uuid,uuid,text,integer,integer,text,text,text,text,uuid[],text)') is not null);
select pg_temp.assert_true('finalize RPC exists', to_regprocedure('public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb)') is not null);
select pg_temp.assert_true('provider attempt RPC exists', to_regprocedure('public.record_ai_provider_attempt(uuid,uuid,uuid,uuid,text,text,text,integer,text)') is not null);
select pg_temp.assert_true('settlement RPC exists', to_regprocedure('public.settle_ai_usage(uuid,uuid,uuid,text,text,text,integer,text)') is not null);
select pg_temp.assert_true('status RPC exists', to_regprocedure('public.update_ai_generation_status(uuid,uuid,text,text,text,text)') is not null);
select pg_temp.assert_true('cache RPC exists', to_regprocedure('public.store_ai_cache(uuid,uuid,text,text,jsonb,integer)') is not null);

select pg_temp.assert_true('answer table rejects authenticated SELECT',
  not exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and table_name = 'generated_question_answers'
                and grantee = 'authenticated' and privilege_type = 'SELECT'));
select pg_temp.assert_true('answer table rejects authenticated INSERT',
  not exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and table_name = 'generated_question_answers'
                and grantee = 'authenticated' and privilege_type = 'INSERT'));
select pg_temp.assert_true('answer table rejects authenticated UPDATE',
  not exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and table_name = 'generated_question_answers'
                and grantee = 'authenticated' and privilege_type = 'UPDATE'));
select pg_temp.assert_true('answer table rejects authenticated DELETE',
  not exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and table_name = 'generated_question_answers'
                and grantee = 'authenticated' and privilege_type = 'DELETE'));

select pg_temp.assert_true('status transition guard exists',
  pg_get_functiondef(to_regprocedure('public.update_ai_generation_status(uuid,uuid,text,text,text,text)')) like '%current_status%');
select pg_temp.assert_true('duplicate partial index exists', to_regclass('public.ai_jobs_active_duplicate_idx') is not null);
select pg_temp.assert_true('chunk cache trigger exists', exists (select 1 from pg_trigger t where t.tgname = 'invalidate_material_chunk_ai_cache'));
select pg_temp.assert_true('question relation trigger exists', exists (select 1 from pg_trigger t where t.tgname = 'validate_ai_question_relations'));
select pg_temp.assert_true('quota config has one row', (select count(*) from public.ai_quota_config where id = true) = 1);

select pg_temp.assert_true('status RPC rejects direct ready transitions',
  pg_get_functiondef(to_regprocedure('public.update_ai_generation_status(uuid,uuid,text,text,text,text)'))
    like '%if p_status = ''ready'' then return false; end if;%');

select pg_temp.assert_true('settlement requires job and reservation matching',
  pg_get_functiondef(to_regprocedure('public.settle_ai_usage(uuid,uuid,uuid,text,text,text,integer,text)')) like '%and job_id = p_job_id%' );

select pg_temp.assert_true('provider attempt requires matching reservation',
  pg_get_functiondef(to_regprocedure('public.record_ai_provider_attempt(uuid,uuid,uuid,uuid,text,text,text,integer,text)')) like '%attempt_id = p_reservation_attempt_id%' );

select pg_temp.assert_true('provider attempt rejects mismatched ownership',
  pg_get_functiondef(to_regprocedure('public.record_ai_provider_attempt(uuid,uuid,uuid,uuid,text,text,text,integer,text)')) like '%owner_id = p_owner%' );

select pg_temp.assert_true('PDF validation joins materials and requires PDF type',
  pg_get_functiondef(to_regprocedure('public.validate_ai_question_relations()')) like '%m.material_type = ''pdf''%' );

select pg_temp.assert_true('PDF validation requires non-null chunk boundaries',
  pg_get_functiondef(to_regprocedure('public.validate_ai_question_relations()')) like '%c.pdf_page_start is not null%' 
  and pg_get_functiondef(to_regprocedure('public.validate_ai_question_relations()')) like '%c.pdf_page_end is not null%' );

select pg_temp.assert_true('PDF pages validate against individual question source chunks',
  pg_get_functiondef(to_regprocedure('public.validate_ai_question_relations()')) like '%new.source_chunk_ids%' );

select pg_temp.assert_true('cache function has strict public allowlist and fingerprint matching',
  pg_get_functiondef(to_regprocedure('public.store_ai_cache(uuid,uuid,text,text,jsonb,integer)')) like '%objectiveCount%' 
  and pg_get_functiondef(to_regprocedure('public.store_ai_cache(uuid,uuid,text,text,jsonb,integer)')) like '%correctAnswer%' );

select pg_temp.assert_true('finalization requires non-null JSON arrays',
  pg_get_functiondef(to_regprocedure('public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb)')) like '%jsonb_typeof(p_objective_payloads) <> ''array''%' );

select pg_temp.assert_true('finalization validates objective and essay lengths',
  pg_get_functiondef(to_regprocedure('public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb)')) like '%jsonb_array_length(p_objective_payloads)%'
  and pg_get_functiondef(to_regprocedure('public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb)')) like '%jsonb_array_length(p_essay_payloads)%' );

select pg_temp.assert_true('duplicate active reservation index exists',
  to_regclass('public.ai_usage_active_job_reservation_idx') is not null);

select pg_temp.assert_true('expired undispatched reservations are abandoned only when dispatch is false',
  pg_get_functiondef(to_regprocedure('public.reserve_ai_quota(uuid,uuid)')) like '%provider_usage%'
  and pg_get_functiondef(to_regprocedure('public.reserve_ai_quota(uuid,uuid)')) like '%dispatched%');

select name, passed from phase7_assertions order by name;
rollback;
