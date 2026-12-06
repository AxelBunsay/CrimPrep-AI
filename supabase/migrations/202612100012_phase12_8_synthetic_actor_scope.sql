-- Synthetic reviewer evidence must never modify shared academic records, including validation.
create function public.guard_question_quality_actor() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.question_quality_reviewers r where r.user_id=new.last_actor and r.scope='synthetic')
 and new.test_owner is distinct from new.last_actor then raise exception 'Synthetic reviewer is restricted to their test scope'; end if;
 return new;
end $$;
revoke all on function public.guard_question_quality_actor() from public,anon,authenticated;
grant execute on function public.guard_question_quality_actor() to service_role;
create trigger guard_question_quality_actor before insert or update on public.question_quality_versions
for each row execute function public.guard_question_quality_actor();
