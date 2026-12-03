begin;

do $$
begin
  if to_regclass('public.learning_events') is null
    or to_regclass('public.mastery_snapshots') is null
    or to_regclass('public.spaced_repetition_items') is null
    or to_regclass('public.study_plans') is null then
    raise exception 'Phase 9 integration tables are missing';
  end if;
end;
$$;

do $$
declare
  owner_a constant uuid := '00000000-0000-4000-8000-000000000901';
  owner_b constant uuid := '00000000-0000-4000-8000-000000000902';
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', owner_a::text, true);
  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'learning_events','mastery_snapshots','difficulty_preferences',
        'spaced_repetition_items','smart_review_recommendations','study_plans','study_plan_days'
      )
      and for_select
  ) then
    raise notice 'Phase 9 owner policies are present';
  else
    raise exception 'Phase 9 owner policies are missing';
  end if;
end;
$$;

rollback;
