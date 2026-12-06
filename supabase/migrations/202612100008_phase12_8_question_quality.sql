-- No real reviewer assignment or academic approval is seeded by this migration.
create table public.question_quality_reviewers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 scope text not null check(scope in ('academic','synthetic')),
 assigned_at timestamptz not null default clock_timestamp()
);
alter table public.question_quality_reviewers enable row level security;
revoke all on public.question_quality_reviewers from public,anon,authenticated;
grant select on public.question_quality_reviewers to authenticated;
grant select,insert,delete on public.question_quality_reviewers to service_role;
create policy "reviewer reads own assignment" on public.question_quality_reviewers for select to authenticated using(user_id=(select auth.uid()));

create function public.question_quality_identity(q jsonb) returns text
language sql immutable security invoker set search_path='' as $$
 select md5(jsonb_build_array(q->>'type',lower(regexp_replace(trim(q->>'prompt'),'\s+',' ','g')),
 (select coalesce(jsonb_agg(x order by x),'[]'::jsonb) from
 (select lower(regexp_replace(trim(value),'\s+',' ','g')) x from jsonb_array_elements_text(
 case when jsonb_typeof(q->'options')='array' then q->'options' else '[]'::jsonb end)) o))::text)
$$;
revoke all on function public.question_quality_identity(jsonb) from public,anon,authenticated;
grant execute on function public.question_quality_identity(jsonb) to service_role;

create table public.question_quality_versions (
 id uuid primary key default gen_random_uuid(),
 lineage_id uuid not null default gen_random_uuid(),
 version integer not null default 1 check(version>0),
 parent_id uuid references public.question_quality_versions(id),
 legacy_mapping_id uuid references public.lesson_knowledge_check_mappings(id),
 origin text not null check(origin in ('legacy','original','synthetic')),
 test_owner uuid references auth.users(id) on delete cascade,
 lesson_id uuid not null references public.learning_lessons(id),
 revision_id uuid not null references public.lesson_revisions(id),
 question jsonb not null check(jsonb_typeof(question)='object'),
 fingerprint text generated always as (public.question_quality_identity(question)) stored,
 audit jsonb not null default '{}'::jsonb,
 state text not null default 'draft' check(state in ('draft','validation_pending','validation_failed','requires_academic_review','approved','published','retired')),
 state_version integer not null default 0,
 validation jsonb,
 approved_by uuid references auth.users(id),
 approval_checklist jsonb,
 review_note text,
 last_actor uuid references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 unique(lineage_id,version),
 check((origin='synthetic')=(test_owner is not null))
);
create unique index question_quality_legacy_import on public.question_quality_versions(legacy_mapping_id) where version=1 and origin='legacy';
create unique index question_quality_published_identity on public.question_quality_versions(fingerprint,coalesce(test_owner,'00000000-0000-0000-0000-000000000000'::uuid)) where state='published';
create unique index question_quality_published_lineage on public.question_quality_versions(lineage_id) where state='published';
create index question_quality_state on public.question_quality_versions(state,created_at);
create table public.question_quality_history (
 id uuid primary key default gen_random_uuid(),
 question_id uuid not null references public.question_quality_versions(id) on delete cascade,
 actor_id uuid references auth.users(id),
 from_state text,to_state text not null, state_version integer not null,
 note text, validation jsonb, checklist jsonb,
 occurred_at timestamptz not null default clock_timestamp(),
 unique(question_id,state_version)
);
alter table public.question_quality_versions enable row level security;
alter table public.question_quality_history enable row level security;
revoke all on public.question_quality_versions,public.question_quality_history from public,anon,authenticated;
grant select on public.question_quality_versions,public.question_quality_history to authenticated;
grant select,insert,update,delete on public.question_quality_versions to service_role;
grant select,insert,delete on public.question_quality_history to service_role;
create policy "assigned reviewers read question versions" on public.question_quality_versions for select to authenticated using (
 exists(select 1 from public.question_quality_reviewers r where r.user_id=(select auth.uid()))
 and (test_owner is null or test_owner=(select auth.uid()))
);
create policy "assigned reviewers read review history" on public.question_quality_history for select to authenticated using (
 exists(select 1 from public.question_quality_versions q where q.id=question_id)
);
create trigger immutable_quality_history before update on public.question_quality_history
for each row execute function public.guard_assessment_rating_snapshot_update();

create function public.guard_question_quality_version() returns trigger
language plpgsql security invoker set search_path='' as $$
declare reviewer_scope text;
begin
 if tg_op='INSERT' then
  if new.state<>'draft' or new.state_version<>0 or new.validation is not null or new.approved_by is not null then raise exception 'New revisions must start as unvalidated drafts'; end if;
  if new.parent_id is not null and not exists(select 1 from public.question_quality_versions p where p.id=new.parent_id and p.lineage_id=new.lineage_id and new.version=p.version+1 and p.test_owner is not distinct from new.test_owner) then raise exception 'Invalid revision lineage'; end if;
  return new;
 end if;
 if (to_jsonb(new)-array['state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) is distinct from
    (to_jsonb(old)-array['state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) then raise exception 'Question content is immutable; create another revision'; end if;
 if new.state_version<>old.state_version+1 or not (
 (old.state='draft' and new.state='validation_pending') or
 (old.state='validation_pending' and new.state in ('validation_failed','requires_academic_review')) or
 (old.state='validation_failed' and new.state='validation_pending') or
 (old.state='requires_academic_review' and new.state in ('approved','validation_pending','retired')) or
 (old.state='approved' and new.state in ('published','retired')) or
 (old.state='published' and new.state='retired')) then raise exception 'Invalid or stale review transition'; end if;
 if new.state in ('requires_academic_review','approved','published') and
 (new.validation->>'validatorVersion' is distinct from 'structural-v1' or new.validation->>'structuralPass' is distinct from 'true' or new.validation->>'academicVerified' is distinct from 'false') then raise exception 'Passing structural evidence required; it is not academic verification'; end if;
 if new.state in ('approved','published','retired') then
  select scope into reviewer_scope from public.question_quality_reviewers where user_id=new.last_actor;
  if reviewer_scope is null or (reviewer_scope='synthetic' and new.test_owner is distinct from new.last_actor) then raise exception 'Designated academic reviewer required'; end if;
  if length(trim(coalesce(new.review_note,'')))<30 then raise exception 'A substantive review note is required'; end if;
 end if;
 if new.state in ('approved','published') then
  if new.approved_by is null or not exists(select 1 from public.question_quality_reviewers r where r.user_id=new.approved_by and (r.scope='academic' or new.test_owner=r.user_id)) then raise exception 'Recorded academic approval required'; end if;
  if exists(select 1 from unnest(array['factualAccuracy','answerDefensibility','sourceCurrency','subjectAlignment','competencyAlignment','cognitiveClassification','difficultyBasis','duplicatePurpose','originality','academicSafety']) k where new.approval_checklist->>k is distinct from 'true') then raise exception 'Complete academic review attestation required'; end if;
  if not exists(select 1 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.lesson_revisions r on r.lesson_id=l.id and r.id=new.revision_id where l.id=new.lesson_id and r.version=l.source_version and r.revision_status='published' and l.status='published' and l.verification_status='verified' and m.status='published' and c.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Current published curriculum alignment required'; end if;
  if not exists(select 1 from public.competency_lesson_mappings c join public.exam_competencies e on e.id=c.competency_id where c.lesson_id=new.lesson_id and c.revision_id=new.revision_id and c.competency_id=(new.question->>'competencyId')::uuid and e.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Revision-linked competency alignment required'; end if;
  if not exists(select 1 from public.bloom_cognitive_levels b where b.id=(new.question->>'bloomLevelId')::uuid) then raise exception 'Cognitive classification required'; end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_question_quality_version() from public,anon,authenticated;
grant execute on function public.guard_question_quality_version() to service_role;
create trigger guard_question_quality_version before insert or update on public.question_quality_versions for each row execute function public.guard_question_quality_version();
create function public.record_question_quality_history() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 insert into public.question_quality_history(question_id,actor_id,from_state,to_state,state_version,note,validation,checklist)
 values(new.id,new.last_actor,case when tg_op='UPDATE' then old.state else null end,new.state,new.state_version,new.review_note,new.validation,new.approval_checklist);
 return new;
end $$;
revoke all on function public.record_question_quality_history() from public,anon,authenticated;
grant execute on function public.record_question_quality_history() to service_role;
create trigger record_question_quality_history after insert or update on public.question_quality_versions for each row execute function public.record_question_quality_history();

create function public.transition_question_quality(p_id uuid,p_expected integer,p_action text,p_actor uuid default null,p_report jsonb default null,p_note text default null,p_checklist jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare q public.question_quality_versions; target text; reviewer_scope text;
begin
 if current_user<>'service_role' then raise exception 'Trusted server required'; end if;
 select * into strict q from public.question_quality_versions where id=p_id for update;
 if q.state_version<>p_expected then return jsonb_build_object('ok',false,'error','stale_review'); end if;
 if p_actor is not null then
  select scope into reviewer_scope from public.question_quality_reviewers where user_id=p_actor;
  if reviewer_scope is null or (reviewer_scope='synthetic' and q.test_owner is distinct from p_actor and p_action<>'validate') then raise exception 'Reviewer access denied'; end if;
  if q.test_owner is not null and q.test_owner is distinct from p_actor then raise exception 'Test scope denied'; end if;
 end if;
 if p_action='validate' then
  if q.state not in ('draft','validation_failed','requires_academic_review') or p_report->>'validatorVersion' is distinct from 'structural-v1' then raise exception 'Invalid validation request'; end if;
  update public.question_quality_versions set state='validation_pending',state_version=state_version+1,last_actor=p_actor,review_note='Automated structural validation; not academic approval',validation=null where id=q.id;
  target:=case when p_report->>'structuralPass'='true' then 'requires_academic_review' else 'validation_failed' end;
  update public.question_quality_versions set state=target,state_version=state_version+1,validation=p_report where id=q.id;
 elsif p_action in ('approve','publish','retire') and p_actor is not null then
  target:=case p_action when 'approve' then 'approved' when 'publish' then 'published' else 'retired' end;
  -- Serializes publication across different versions, not just duplicate clicks.
  if p_action='publish' then perform pg_advisory_xact_lock(hashtextextended(q.fingerprint,0)); end if;
  update public.question_quality_versions set state=target,state_version=state_version+1,last_actor=p_actor,review_note=p_note,
  approved_by=case when p_action='approve' then p_actor else approved_by end,
  approval_checklist=case when p_action='approve' then p_checklist else approval_checklist end where id=q.id;
 else raise exception 'Invalid review action'; end if;
 return jsonb_build_object('ok',true,'state',target);
end $$;
revoke all on function public.transition_question_quality(uuid,integer,text,uuid,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.transition_question_quality(uuid,integer,text,uuid,jsonb,text,jsonb) to service_role;

-- Same view contract as Phase 12.7; publication is now an explicit prerequisite.
create or replace view public.mock_exam_question_bank with(security_invoker=true) as
select q.id,l.id lesson_id,r.id revision_id,r.version revision_version,l.title lesson_title,l.slug lesson_slug,
 s.id subject_id,s.official_name subject_name,s.subject_code,c.id coverage_id,c.title coverage_title,c.slug coverage_slug,
 q.question,(q.question->>'bloomLevelId')::uuid cognitive_level_id,
 'manually_reviewed'::text classification_status,q.fingerprint,q.test_owner,q.legacy_mapping_id,q.version qa_revision
from public.question_quality_versions q
join public.learning_lessons l on l.id=q.lesson_id and l.status='published' and l.verification_status='verified'
join public.lesson_revisions r on r.id=q.revision_id and r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published'
join public.learning_modules m on m.id=l.module_id and m.status='published'
join public.learning_coverage_areas c on c.id=m.coverage_area_id
join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id and s.id=(q.question->>'subjectId')::uuid
where q.state='published';
revoke all on public.mock_exam_question_bank from public,anon,authenticated;
grant select on public.mock_exam_question_bank to service_role;

create or replace function public.create_mock_examination(p_owner uuid,p_count integer,p_minutes integer,p_subject uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 policy public.rating_policies; part record; item record; sid uuid; jid uuid; qid uuid;
 started jsonb; allocation jsonb; total integer; n integer:=0; payload jsonb;
begin
 if current_user <> 'service_role' or p_owner is null then raise exception 'Trusted server required'; end if;
 if p_count is null or p_count not between 1 and 180 or p_minutes is null or p_minutes not between 1 and 360 then raise exception 'Invalid configuration'; end if;
 select * into strict policy from public.rating_policies where status='active';
 if p_subject is not null and not exists(select 1 from public.rating_policy_subject_weights where policy_id=policy.id and blueprint_subject_id=p_subject) then raise exception 'Invalid subject'; end if;
 with weights as (
 select blueprint_subject_id id,sort_order,case when p_subject is null then weight_percentage else 100 end weight
 from public.rating_policy_subject_weights where policy_id=policy.id and (p_subject is null or blueprint_subject_id=p_subject)
 ), quotas as (
 select *,floor(p_count*weight/100)::integer base,p_count*weight/100-floor(p_count*weight/100) remainder from weights
 ), ranked as (
 select *,row_number() over(order by remainder desc,sort_order,id) rank,p_count-sum(base) over() left_over from quotas
 ) select jsonb_agg(jsonb_build_object('subjectId',id,'count',base+case when rank<=left_over then 1 else 0 end) order by sort_order),sum(base+case when rank<=left_over then 1 else 0 end)
 into allocation,total from ranked;
 if total is distinct from p_count then raise exception 'Allocation mismatch'; end if;
 if p_subject is null and (jsonb_array_length(allocation)<>6 or exists(select 1 from jsonb_array_elements(allocation) x where (x->>'count')::integer=0)) then raise exception 'Choose a count covering all six subjects'; end if;
 for part in select * from jsonb_to_recordset(allocation) as x("subjectId" uuid,count integer) loop
 if (select count(*) from public.mock_exam_question_bank where subject_id=part."subjectId" and (test_owner is null or test_owner=p_owner))<part.count then
 return jsonb_build_object('ok',false,'error','insufficient_questions','allocation',allocation); end if;
 end loop;
 insert into public.review_sessions(owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,coverage_summary)
 values(p_owner,'Mock Board Examination','saved','quiz','{multiple_choice,true_false,multiple_response,identification}',p_count,0,'mixed',true,p_minutes,'english','Application-defined practice; not an official PRC examination') returning id into sid;
 insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
 values(p_owner,sid,'ready','quiz',p_count,0,'mixed','english',sid::text,sid::text,'{}','pre-authored','mock-exam-v1',clock_timestamp()) returning id into jid;
 for part in select * from jsonb_to_recordset(allocation) as x("subjectId" uuid,count integer) loop
 for item in select * from public.mock_exam_question_bank where subject_id=part."subjectId" and (test_owner is null or test_owner=p_owner) order by fingerprint limit part.count loop
 n:=n+1;
 insert into public.review_session_lesson_sources(owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
 values(p_owner,sid,item.lesson_id,item.revision_id,jsonb_build_object('lesson_id',item.lesson_id,'revision_id',item.revision_id,'revision_version',item.revision_version,'provenance','built-in-lesson')) on conflict do nothing;
 payload:=jsonb_build_object('question',item.question->>'prompt','options',item.question->'options','sourceLessonIds',jsonb_build_array(item.lesson_id),'revisionIds',jsonb_build_array(item.revision_id),'blueprintSubjectId',item.subject_id,'coverageAreaId',item.coverage_id,'coverageTitle',item.coverage_title,'lessonTitle',item.lesson_title,'lessonHref','/library/'||item.subject_code||'/'||item.coverage_slug||'/'||item.lesson_slug,'checkMappingId',item.legacy_mapping_id,'qaQuestionId',item.id,'qaRevision',item.qa_revision,'qaSources',item.question->'sources','contentFingerprint',item.fingerprint,'sourceDifficulty',coalesce(item.question->>'difficulty','unclassified'),'referenceIds',(select jsonb_agg(reference_id order by reference_id) from public.lesson_references where lesson_id=item.lesson_id),'competencyMappings',(select jsonb_agg(jsonb_build_object('id',id,'competencyId',competency_id,'revisionId',revision_id) order by id) from public.competency_lesson_mappings where lesson_id=item.lesson_id and revision_id=item.revision_id),'aiGenerated',false);
 insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,difficulty,ai_generated,ambiguous,source_version,blueprint_subject_id,created_at)
 values(p_owner,jid,sid,item.question->>'type',payload,case item.question->>'difficulty' when 'moderate' then 'intermediate' when 'difficult' then 'hard' else 'easy' end,false,false,'lesson:'||item.lesson_id||':revision:'||item.revision_version,item.subject_id,clock_timestamp()) returning id into qid;
 -- Preserve the mapped cognitive classification rather than reclassifying the prompt.
 update public.generated_questions set bloom_level_id=item.cognitive_level_id,
 bloom_mapping_status=item.classification_status,
 bloom_source_snapshot=jsonb_build_object('knowledgeCheckMappingId',item.legacy_mapping_id,'qaQuestionId',item.id,'qaRevision',item.qa_revision,'revisionId',item.revision_id,'classificationStatus',item.classification_status,'source','stored-lesson-knowledge-check-mapping')
 where id=qid and owner_id=p_owner;
 insert into public.generated_question_answers(owner_id,question_id,answer_payload)
 values(p_owner,qid,jsonb_build_object('correctAnswer',item.question->'answer','correctAnswers',case when jsonb_typeof(item.question->'answer')='array' then item.question->'answer' else null end,'explanation',item.question->>'explanation'));
 end loop; end loop;
 if n<>p_count then raise exception 'Question bank changed; retry'; end if;
 started:=public.start_assessment_attempt(p_owner,sid,'exam',p_minutes*60);
 if not coalesce((started->>'ok')::boolean,false) then raise exception 'Assessment initialization failed'; end if;
 insert into public.mock_examinations(attempt_id,owner_id,policy_id,configuration)
 values((started->>'attemptId')::uuid,p_owner,policy.id,jsonb_build_object('questionCount',p_count,'durationMinutes',p_minutes,'subjectId',p_subject,'allocation',allocation,'policyVersion',policy.version,'selectionVersion','quality-published-v1','difficulty','unclassified'));
 return started;
end $$;
revoke all on function public.create_mock_examination(uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.create_mock_examination(uuid,integer,integer,uuid) to service_role;

-- Aggregate only: one latest answered observation per learner, no learner identities returned.
create function public.question_quality_empirical(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 with latest as (
 select distinct on (s.owner_id) s.is_correct from public.assessment_objective_scores s
 join public.assessment_attempt_questions q on q.id=s.attempt_question_id
 join public.assessment_attempts a on a.id=q.attempt_id and a.status in ('submitted','expired')
 where q.question_payload->>'qaQuestionId'=p_id::text and s.answered
 order by s.owner_id,a.submitted_at desc,q.id
 ) select jsonb_build_object('answered',count(*),'correct',count(*) filter(where is_correct)) from latest
$$;
revoke all on function public.question_quality_empirical(uuid) from public,anon,authenticated;
grant execute on function public.question_quality_empirical(uuid) to service_role;
