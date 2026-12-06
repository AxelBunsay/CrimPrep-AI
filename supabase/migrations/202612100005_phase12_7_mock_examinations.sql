-- Mock exams reuse the assessment engine. This view is trusted-server-only.
create view public.mock_exam_question_bank with (security_invoker=true) as
with candidates as (
 select k.id, l.id lesson_id,r.id revision_id,r.version revision_version,l.title lesson_title,l.slug lesson_slug,
 s.id subject_id,s.official_name subject_name,s.subject_code,c.id coverage_id,c.title coverage_title,c.slug coverage_slug,
 q.value question,k.cognitive_level_id,k.classification_status,
 md5(jsonb_build_array(q.value->>'type',lower(trim(q.value->>'prompt')),q.value->'options')::text) fingerprint
 from public.learning_lessons l
 join public.learning_modules m on m.id=l.module_id and m.status='published'
 join public.learning_coverage_areas c on c.id=m.coverage_area_id
 join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
 join public.lesson_revisions r on r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published'
 cross join lateral jsonb_array_elements(l.knowledge_checks) with ordinality q(value,idx)
 join public.lesson_knowledge_check_mappings k on k.lesson_id=l.id and k.revision_id=r.id and k.check_index=q.idx
 where l.status='published' and l.verification_status='verified'
 and q.value->>'type' in ('multiple_choice','true_false','multiple_response','identification')
 and length(trim(q.value->>'prompt'))>0 and q.value->'answer' is not null
 and exists(select 1 from public.competency_lesson_mappings x where x.lesson_id=l.id and x.revision_id=r.id)
 and exists(select 1 from public.lesson_references x join public.academic_references a on a.id=x.reference_id and a.verification_status='verified' where x.lesson_id=l.id)
), usable as (
 select fingerprint from candidates group by fingerprint
 having count(distinct subject_id)=1 and count(distinct (question->'answer')::text)=1
)
select distinct on (b.fingerprint) b.* from candidates b join usable u using(fingerprint)
order by b.fingerprint,b.lesson_id,b.id;
revoke all on public.mock_exam_question_bank from public,anon,authenticated;
grant select on public.mock_exam_question_bank to service_role;

create table public.mock_examinations (
 attempt_id uuid primary key references public.assessment_attempts(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 policy_id uuid not null references public.rating_policies(id),
 configuration jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table public.mock_examinations enable row level security;
revoke all on public.mock_examinations from public,anon,authenticated;
grant select on public.mock_examinations to authenticated;
grant select,insert,delete on public.mock_examinations to service_role;
create policy "owner reads mock exams" on public.mock_examinations for select to authenticated using ((select auth.uid())=owner_id);
create trigger immutable_mock_configuration before update on public.mock_examinations
for each row execute function public.guard_assessment_rating_snapshot_update();

create function public.create_mock_examination(p_owner uuid,p_count integer,p_minutes integer,p_subject uuid default null)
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
 if (select count(*) from public.mock_exam_question_bank where subject_id=part."subjectId")<part.count then
 return jsonb_build_object('ok',false,'error','insufficient_questions','allocation',allocation); end if;
 end loop;
 insert into public.review_sessions(owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,coverage_summary)
 values(p_owner,'Mock Board Examination','saved','quiz','{multiple_choice,true_false,multiple_response,identification}',p_count,0,'mixed',true,p_minutes,'english','Application-defined practice; not an official PRC examination') returning id into sid;
 insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
 values(p_owner,sid,'ready','quiz',p_count,0,'mixed','english',sid::text,sid::text,'{}','pre-authored','mock-exam-v1',clock_timestamp()) returning id into jid;
 for part in select * from jsonb_to_recordset(allocation) as x("subjectId" uuid,count integer) loop
 for item in select * from public.mock_exam_question_bank where subject_id=part."subjectId" order by fingerprint limit part.count loop
 n:=n+1;
 insert into public.review_session_lesson_sources(owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
 values(p_owner,sid,item.lesson_id,item.revision_id,jsonb_build_object('lesson_id',item.lesson_id,'revision_id',item.revision_id,'revision_version',item.revision_version,'provenance','built-in-lesson')) on conflict do nothing;
 payload:=jsonb_build_object('question',item.question->>'prompt','options',item.question->'options','sourceLessonIds',jsonb_build_array(item.lesson_id),'revisionIds',jsonb_build_array(item.revision_id),'blueprintSubjectId',item.subject_id,'coverageAreaId',item.coverage_id,'coverageTitle',item.coverage_title,'lessonTitle',item.lesson_title,'lessonHref','/library/'||item.subject_code||'/'||item.coverage_slug||'/'||item.lesson_slug,'checkMappingId',item.id,'contentFingerprint',item.fingerprint,'sourceDifficulty','unclassified','aiGenerated',false);
 insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,difficulty,ai_generated,ambiguous,source_version,blueprint_subject_id,created_at)
 values(p_owner,jid,sid,item.question->>'type',payload,'easy',false,false,'lesson:'||item.lesson_id||':revision:'||item.revision_version,item.subject_id,clock_timestamp()) returning id into qid;
 insert into public.generated_question_answers(owner_id,question_id,answer_payload)
 values(p_owner,qid,jsonb_build_object('correctAnswer',item.question->'answer','correctAnswers',case when jsonb_typeof(item.question->'answer')='array' then item.question->'answer' else null end,'explanation',item.question->>'explanation'));
 end loop; end loop;
 if n<>p_count then raise exception 'Question bank changed; retry'; end if;
 started:=public.start_assessment_attempt(p_owner,sid,'exam',p_minutes*60);
 if not coalesce((started->>'ok')::boolean,false) then raise exception 'Assessment initialization failed'; end if;
 insert into public.mock_examinations(attempt_id,owner_id,policy_id,configuration)
 values((started->>'attemptId')::uuid,p_owner,policy.id,jsonb_build_object('questionCount',p_count,'durationMinutes',p_minutes,'subjectId',p_subject,'allocation',allocation,'policyVersion',policy.version,'selectionVersion','unique-objective-v1','difficulty','unclassified'));
 return started;
end $$;
revoke all on function public.create_mock_examination(uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.create_mock_examination(uuid,integer,integer,uuid) to service_role;
