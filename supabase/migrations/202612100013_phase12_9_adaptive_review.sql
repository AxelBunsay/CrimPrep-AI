-- Adaptive review extends existing assessment evidence and study-plan preferences.
create table public.adaptive_test_owners(owner_id uuid primary key references auth.users(id) on delete cascade);
alter table public.adaptive_test_owners enable row level security;
revoke all on public.adaptive_test_owners from public,anon,authenticated;
grant select on public.adaptive_test_owners to authenticated;
grant select,insert,delete on public.adaptive_test_owners to service_role;
create policy "read own adaptive test marker" on public.adaptive_test_owners for select to authenticated using(owner_id=(select auth.uid()));
-- Reserved .test addresses are existing local test owners, never real academic evidence.
insert into public.adaptive_test_owners select id from auth.users where email like '%@example.test';

create table public.adaptive_plan_state(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision integer not null default 0 check(revision>=0),
 updated_at timestamptz not null default now()
);
create table public.adaptive_plan_items(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 plan_id uuid not null,scheduled_on date not null,minutes integer not null check(minutes between 5 and 60),
 activity jsonb not null check(jsonb_typeof(activity)='object'),model_version text not null,
 status text not null default 'planned' check(status in ('planned','completed','postponed','skipped','superseded')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 foreign key(plan_id,owner_id) references public.study_plans(id,owner_id) on delete cascade
);
create index adaptive_plan_owner_date on public.adaptive_plan_items(owner_id,scheduled_on);
create table public.adaptive_plan_history(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 revision integer not null,action text not null,item_id uuid references public.adaptive_plan_items(id) on delete cascade,
 details jsonb not null,occurred_at timestamptz not null default now(),unique(owner_id,revision)
);
alter table public.adaptive_plan_state enable row level security;
alter table public.adaptive_plan_items enable row level security;
alter table public.adaptive_plan_history enable row level security;
revoke all on public.adaptive_plan_state,public.adaptive_plan_items,public.adaptive_plan_history from public,anon,authenticated;
grant select on public.adaptive_plan_state,public.adaptive_plan_items,public.adaptive_plan_history to authenticated;
grant select,insert,update,delete on public.adaptive_plan_state,public.adaptive_plan_items to service_role;
grant select,insert,delete on public.adaptive_plan_history to service_role;
create policy "read own adaptive state" on public.adaptive_plan_state for select to authenticated using(owner_id=(select auth.uid()));
create policy "read own adaptive items" on public.adaptive_plan_items for select to authenticated using(owner_id=(select auth.uid()));
create policy "read own adaptive history" on public.adaptive_plan_history for select to authenticated using(owner_id=(select auth.uid()));
create trigger adaptive_history_immutable before update on public.adaptive_plan_history for each row execute function public.guard_assessment_rating_snapshot_update();
grant select on public.flashcards,public.flashcard_decks,public.flashcard_review_history,public.user_lesson_progress,public.smart_notes to service_role;
grant select,insert,update on public.study_plans to service_role;

create function public.read_adaptive_bundle(p_owner uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if current_user<>'service_role' or p_owner is null then raise exception 'Trusted owner context required'; end if;
 if (select count(*) from public.assessment_attempt_questions where owner_id=p_owner)>10000 then raise exception 'Adaptive evidence capacity exceeded; no partial mastery report allowed'; end if;
 select jsonb_build_object(
 'asOf',now(),'syntheticOwner',exists(select 1 from public.adaptive_test_owners where owner_id=p_owner),
 'events',(select coalesce(jsonb_agg(e order by e->>'at',e->>'id'),'[]'::jsonb) from (
 select jsonb_build_object('id',q.id,'attemptId',q.attempt_id,
 'identity',md5(public.question_quality_normalized_identity(jsonb_build_object('type',q.question_type,'prompt',coalesce(q.question_payload->>'question',q.question_payload->>'prompt'),'options',q.question_payload->'options'))),
 'revisionIds',coalesce(q.question_payload->'revisionIds','[]'::jsonb),'at',a.submitted_at,
 'outcome',case when q.question_type='essay' then case when ee.evaluation_status in ('pending','failed') then 'pending' else 'ungraded' end when s.answered=false then 'unanswered' when s.is_correct=true then 'correct' when s.is_correct=false and s.answered then 'incorrect' else 'ungraded' end,
 'subjectId',q.blueprint_subject_id,'coverageId',q.coverage_area_id,'competencyId',q.competency_id,'bloomId',q.bloom_level_id,
 'lessonIds',coalesce(q.question_payload->'sourceLessonIds','[]'::jsonb),
 'synthetic',exists(select 1 from public.adaptive_test_owners where owner_id=p_owner) or coalesce(j.provider in ('mock','test_mock') or j.model ilike '%mock%' or q.question_payload->>'synthetic'='true' or qa.test_owner is not null,false),
 'mode',a.mode_code,'source',case when m.attempt_id is not null then 'mock_examination' when j.model='mistake-retry-v1' then 'mistake_retry' when j.provider='pre-authored' then 'curriculum_practice' else 'regular_assessment' end) e
 from public.assessment_attempt_questions q join public.assessment_attempts a on a.id=q.attempt_id and a.owner_id=q.owner_id
 left join public.assessment_objective_scores s on s.attempt_question_id=q.id and s.owner_id=q.owner_id
 left join public.assessment_essay_evaluations ee on ee.attempt_question_id=q.id and ee.owner_id=q.owner_id
 left join public.generated_questions g on g.id=q.generated_question_id and g.owner_id=q.owner_id
 left join public.ai_generation_jobs j on j.id=g.job_id and j.owner_id=q.owner_id
 left join public.mock_examinations m on m.attempt_id=a.id and m.owner_id=q.owner_id
 left join public.question_quality_versions qa on qa.id::text=q.question_payload->>'qaQuestionId'
 where q.owner_id=p_owner and a.status in ('submitted','expired') and a.submitted_at is not null
 ) events),
 'subjects',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.official_name,'weight',w.weight_percentage) order by w.sort_order),'[]'::jsonb) from public.rating_policy_subject_weights w join public.rating_policies p on p.id=w.policy_id and p.status='active' join public.exam_blueprint_subjects s on s.id=w.blueprint_subject_id),
 'coverage',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',title,'subjectId',blueprint_subject_id)),'[]'::jsonb) from public.learning_coverage_areas),
 'competencies',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',title,'subjectId',blueprint_subject_id)),'[]'::jsonb) from public.exam_competencies),
 'blooms',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',level_name)),'[]'::jsonb) from public.bloom_cognitive_levels),
 'lessons',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'label',l.title,'subjectId',c.blueprint_subject_id,'coverageId',c.id,'href','/library/'||s.subject_code||'/'||c.slug||'/'||l.slug,
 'competencyIds',(select coalesce(jsonb_agg(x.competency_id),'[]'::jsonb) from public.competency_lesson_mappings x join public.lesson_revisions r on r.id=x.revision_id and r.lesson_id=l.id and r.version=l.source_version where x.lesson_id=l.id)) order by l.title,l.id),'[]'::jsonb)
 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id where l.status='published' and l.verification_status='verified' and m.status='published'),
 'flashcards',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'deckId',f.deck_id,'title',d.title,'dueAt',f.due_at,'outcome',f.last_outcome,'lessonId',f.source_lesson_id) order by f.due_at,f.id),'[]'::jsonb) from public.flashcards f join public.flashcard_decks d on d.id=f.deck_id and d.owner_id=f.owner_id where f.owner_id=p_owner),
 'flashcardHistory',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'cardId',card_id,'outcome',outcome,'at',reviewed_at) order by reviewed_at),'[]'::jsonb) from public.flashcard_review_history where owner_id=p_owner),
 'lessonProgress',(select coalesce(jsonb_agg(jsonb_build_object('lessonId',lesson_id,'completed',completed,'at',updated_at)),'[]'::jsonb) from public.user_lesson_progress where owner_id=p_owner),
 'notes',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title)),'[]'::jsonb) from public.smart_notes where owner_id=p_owner and status='approved'),
 'eligible',(select count(*) from public.mock_exam_question_bank where test_owner is null),
 'plan',(select to_jsonb(p) from public.study_plans p where owner_id=p_owner),
 'revision',coalesce((select revision from public.adaptive_plan_state where owner_id=p_owner),0),
 'items',(select coalesce(jsonb_agg(to_jsonb(i) order by scheduled_on,created_at,id),'[]'::jsonb) from public.adaptive_plan_items i where owner_id=p_owner),
 'history',(select coalesce(jsonb_agg(to_jsonb(h) order by revision desc),'[]'::jsonb) from (select * from public.adaptive_plan_history where owner_id=p_owner order by revision desc limit 100) h)
 ) into result;
 return result;
end $$;
revoke all on function public.read_adaptive_bundle(uuid) from public,anon,authenticated;
grant execute on function public.read_adaptive_bundle(uuid) to service_role;

create function public.mutate_adaptive_plan(p_owner uuid,p_expected integer,p_action text,p_preferences jsonb default null,p_items jsonb default null,p_item uuid default null,p_date date default null,p_minutes integer default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_revision integer; plan public.study_plans; item public.adaptive_plan_items; row jsonb; target date; duration integer; today date; used_minutes integer; used_count integer; details jsonb;
begin
 if current_user<>'service_role' or p_owner is null then raise exception 'Trusted owner context required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('adaptive:'||p_owner::text,0));
 insert into public.adaptive_plan_state(owner_id) values(p_owner) on conflict do nothing;
 select revision into v_revision from public.adaptive_plan_state where owner_id=p_owner for update;
 if p_expected is distinct from v_revision then return jsonb_build_object('ok',false,'error','stale_plan'); end if;
 if p_action='generate' then
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>100 then raise exception 'Invalid plan items'; end if;
  if not exists(select 1 from pg_timezone_names where name=p_preferences->>'timezone') then raise exception 'Invalid timezone'; end if;
  insert into public.study_plans(owner_id,daily_minutes,preferred_weekdays,review_length_minutes,timezone)
  values(p_owner,(p_preferences->>'dailyMinutes')::integer,array(select jsonb_array_elements_text(p_preferences->'weekdays')::smallint),(p_preferences->>'sessionMinutes')::integer,p_preferences->>'timezone')
  on conflict(owner_id) do update set daily_minutes=excluded.daily_minutes,preferred_weekdays=excluded.preferred_weekdays,review_length_minutes=excluded.review_length_minutes,timezone=excluded.timezone,updated_at=now();
 end if;
 select * into strict plan from public.study_plans where owner_id=p_owner;
 today:=(now() at time zone plan.timezone)::date;
 if p_action='generate' then
  update public.adaptive_plan_items set status='superseded',updated_at=now() where owner_id=p_owner and status='planned' and scheduled_on between today and today+6;
  for row in select * from jsonb_array_elements(p_items) loop
   target:=(row->>'date')::date; duration:=(row->>'minutes')::integer;
   if target<today or target>today+6 or not (extract(dow from target)::integer=any(plan.preferred_weekdays)) or duration not between 5 and least(60,plan.review_length_minutes) or row->>'kind' not in ('lesson','flashcards','mistake','note') or row->>'href' not like '/%' or length(row->>'title')>200 or length(row->>'reason')>2000 then raise exception 'Invalid generated activity'; end if;
   select coalesce(sum(minutes),0),count(*) into used_minutes,used_count from public.adaptive_plan_items where owner_id=p_owner and scheduled_on=target and status in ('planned','postponed','completed');
   if used_minutes+duration+used_count*5>plan.daily_minutes then raise exception 'Daily capacity exceeded'; end if;
   if exists(select 1 from public.adaptive_plan_items where owner_id=p_owner and scheduled_on=target and status in ('planned','postponed','completed') and activity->>'key'=row->>'key') then raise exception 'Duplicate daily activity'; end if;
   insert into public.adaptive_plan_items(owner_id,plan_id,scheduled_on,minutes,activity,model_version) values(p_owner,plan.id,target,duration,row-array['date','minutes'],'adaptive-v1');
  end loop;
  details:=jsonb_build_object('preferences',p_preferences,'generated',jsonb_array_length(p_items),'modelVersion','adaptive-v1');
 elsif p_action in ('complete','skip','postpone','reschedule') then
  select * into strict item from public.adaptive_plan_items where id=p_item and owner_id=p_owner for update;
  if item.status not in ('planned','postponed') then raise exception 'Activity already finalized'; end if;
  target:=case when p_action in ('postpone','reschedule') then coalesce(p_date,item.scheduled_on) else item.scheduled_on end;duration:=case when p_action in ('postpone','reschedule') then coalesce(p_minutes,item.minutes) else item.minutes end;
  if p_action in ('postpone','reschedule') then
   if exists(select 1 from public.adaptive_plan_items where owner_id=p_owner and id<>item.id and scheduled_on=target and status in ('planned','postponed','completed') and activity->>'key'=item.activity->>'key') then raise exception 'Duplicate daily activity'; end if;
   if target<today or not (extract(dow from target)::integer=any(plan.preferred_weekdays)) or duration not between 5 and 60 then raise exception 'Choose available date and valid duration'; end if;
   select coalesce(sum(minutes),0),count(*) into used_minutes,used_count from public.adaptive_plan_items where owner_id=p_owner and id<>item.id and scheduled_on=target and status in ('planned','postponed','completed');
   if used_minutes+duration+used_count*5>plan.daily_minutes then raise exception 'Daily capacity exceeded'; end if;
  end if;
  if p_action='complete' and item.scheduled_on>today then raise exception 'Future activity cannot be completed'; end if;
  update public.adaptive_plan_items set status=case p_action when 'complete' then 'completed' when 'skip' then 'skipped' else 'postponed' end,scheduled_on=target,minutes=duration,updated_at=now() where id=item.id;
  details:=jsonb_build_object('fromDate',item.scheduled_on,'date',target,'minutes',duration,'selfReported',true);
 else raise exception 'Invalid plan action'; end if;
 update public.adaptive_plan_state set revision=revision+1,updated_at=now() where owner_id=p_owner;
 insert into public.adaptive_plan_history(owner_id,revision,action,item_id,details) values(p_owner,v_revision+1,p_action,p_item,details);
 return jsonb_build_object('ok',true,'revision',v_revision+1);
end $$;
revoke all on function public.mutate_adaptive_plan(uuid,integer,text,jsonb,jsonb,uuid,date,integer) from public,anon,authenticated;
grant execute on function public.mutate_adaptive_plan(uuid,integer,text,jsonb,jsonb,uuid,date,integer) to service_role;
