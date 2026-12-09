-- Read-only local acceptance assertions. Run with ON_ERROR_STOP; no security bypass.
begin;
do $$
declare relation text; signature text;
begin
  foreach relation in array array['adaptive_test_owners','adaptive_plan_state','adaptive_plan_items','adaptive_plan_history'] loop
    if not exists(select 1 from pg_class where oid=('public.'||relation)::regclass and relrowsecurity) then raise exception 'RLS missing: %',relation; end if;
    if not has_table_privilege('authenticated','public.'||relation,'SELECT') then raise exception 'Owner read missing: %',relation; end if;
    if has_table_privilege('authenticated','public.'||relation,'INSERT,UPDATE,DELETE') or has_table_privilege('anon','public.'||relation,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Unauthorized direct access: %',relation; end if;
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=relation and cmd='SELECT' and qual like '%uid()%') then raise exception 'Owner predicate missing: %',relation; end if;
  end loop;
  foreach signature in array array['public.read_adaptive_bundle(uuid)','public.mutate_adaptive_plan(uuid,integer,text,jsonb,jsonb,uuid,date,integer)'] loop
    if has_function_privilege('authenticated',signature,'EXECUTE') or has_function_privilege('anon',signature,'EXECUTE') or not has_function_privilege('service_role',signature,'EXECUTE') then raise exception 'RPC grant invalid: %',signature; end if;
    if exists(select 1 from pg_proc where oid=signature::regprocedure and (prosecdef or not ('search_path=""'=any(proconfig)))) then raise exception 'RPC security context invalid: %',signature; end if;
  end loop;
  if has_table_privilege('service_role','public.adaptive_plan_history','UPDATE') then raise exception 'History update exposed'; end if;
  if not exists(select 1 from pg_trigger where tgrelid='public.adaptive_plan_history'::regclass and tgname='adaptive_history_immutable' and tgenabled='O') then raise exception 'Immutable history guard missing'; end if;
  if not exists(select 1 from pg_event_trigger where evtname='ensure_rls' and evtenabled='O') then raise exception 'RLS event trigger missing'; end if;
  if exists(select 1 from pg_roles where rolname in ('anon','authenticated') and (rolsuper or rolbypassrls)) then raise exception 'Public role elevated'; end if;
  if (select count(*) from public.learning_lessons)<>126 or (select count(*) from public.lesson_knowledge_check_mappings)<>608 or (select count(*) from public.question_quality_versions)<>620 then raise exception 'Instance A inventory changed'; end if;
  if exists(select 1 from public.question_quality_reviewers) or exists(select 1 from public.question_quality_versions where test_owner is not null) or exists(select 1 from public.mock_exam_question_bank) then raise exception 'Unexpected reviewer, synthetic QA or eligible publication'; end if;
  if exists(select 1 from auth.users where email like 'adaptive-%@example.test') then raise exception 'Acceptance owner not cleaned'; end if;
  raise notice 'Phase 12.9 security assertions passed';
end $$;
rollback;
