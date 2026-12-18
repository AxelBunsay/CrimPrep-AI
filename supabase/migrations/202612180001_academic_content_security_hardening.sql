-- Academic content security hardening. Additive controls only; existing learner rows are not rewritten.

create or replace function public.guard_published_lesson_revision_immutable()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.revision_status='published' then raise exception 'Published lesson revisions are immutable; create a new revision'; end if;
    return old;
  end if;
  if old.revision_status='published' then raise exception 'Published lesson revisions are immutable; create a new revision'; end if;
  return new;
end $$;
revoke all on function public.guard_published_lesson_revision_immutable() from public,anon,authenticated;
drop trigger if exists published_lesson_revision_immutable on public.lesson_revisions;
create trigger published_lesson_revision_immutable
before update or delete on public.lesson_revisions
for each row execute function public.guard_published_lesson_revision_immutable();

create or replace function public.guard_review_lesson_source()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_session_owner uuid; v_revision_version integer; v_source_version integer; v_module_status text;
begin
  select s.owner_id into v_session_owner from public.review_sessions s where s.id=new.review_session_id;
  if v_session_owner is null or v_session_owner<>new.owner_id then
    raise exception 'Review source owner must match its review session';
  end if;
  select l.source_version,m.status,r.version into v_source_version,v_module_status,v_revision_version
  from public.learning_lessons l
  join public.learning_modules m on m.id=l.module_id
  join public.lesson_revisions r on r.lesson_id=l.id and r.id=new.revision_id
  where l.id=new.lesson_id and l.status='published' and l.verification_status='verified'
    and m.status='published' and r.revision_status='published';
  if not found or v_revision_version is distinct from v_source_version then
    raise exception 'Current published lesson revision is required for new review provenance';
  end if;
  if new.source_snapshot->>'lesson_id' is distinct from new.lesson_id::text
     or new.source_snapshot->>'revision_id' is distinct from new.revision_id::text
     or (new.source_snapshot ? 'revision_version' and (new.source_snapshot->>'revision_version')::integer is distinct from v_revision_version)
     or (new.source_snapshot ? 'source_version' and (new.source_snapshot->>'source_version')::integer is distinct from v_source_version) then
    raise exception 'Review source snapshot does not match its lesson and revision';
  end if;
  return new;
end $$;
revoke all on function public.guard_review_lesson_source() from public,anon,authenticated;
drop trigger if exists validate_review_lesson_source on public.review_session_lesson_sources;
create trigger validate_review_lesson_source
before insert or update on public.review_session_lesson_sources
for each row execute function public.guard_review_lesson_source();

alter table public.question_quality_versions add column if not exists author_id uuid;

create or replace function public.guard_question_quality_version() returns trigger
language plpgsql security invoker set search_path='' as $$
declare reviewer_scope text;
begin
 if tg_op='INSERT' then
  if new.state<>'draft' or new.state_version<>0 or new.validation is not null or new.approved_by is not null then raise exception 'New revisions must start as unvalidated drafts'; end if;
  if new.author_id is null and new.origin<>'legacy' then raise exception 'Question author identity is required'; end if;
  if new.parent_id is not null and not exists(select 1 from public.question_quality_versions p where p.id=new.parent_id and p.lineage_id=new.lineage_id and new.version=p.version+1 and p.test_owner is not distinct from new.test_owner) then raise exception 'Invalid revision lineage'; end if;
  return new;
 end if;
 if (to_jsonb(new)-array['fingerprint','state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) is distinct from
    (to_jsonb(old)-array['fingerprint','state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) then raise exception 'Question content and author identity are immutable; create another revision'; end if;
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
  if new.author_id is null then raise exception 'Author attribution is required before academic approval'; end if;
  if new.author_id=new.last_actor or new.author_id=new.approved_by then raise exception 'Authors cannot approve or publish their own submissions'; end if;
  if new.approved_by is null or not exists(select 1 from public.question_quality_reviewers r where r.user_id=new.approved_by and (r.scope='academic' or new.test_owner=r.user_id)) then raise exception 'Recorded academic approval required'; end if;
  if exists(select 1 from unnest(array['factualAccuracy','answerDefensibility','sourceCurrency','subjectAlignment','competencyAlignment','cognitiveClassification','difficultyBasis','duplicatePurpose','originality','academicSafety']) k where new.approval_checklist->>k is distinct from 'true') then raise exception 'Complete academic review attestation required'; end if;
  if not exists(select 1 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.lesson_revisions r on r.lesson_id=l.id and r.id=new.revision_id where l.id=new.lesson_id and r.version=l.source_version and r.revision_status='published' and l.status='published' and l.verification_status='verified' and m.status='published' and c.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Current published curriculum alignment required'; end if;
  if not exists(select 1 from public.competency_lesson_mappings c join public.exam_competencies e on e.id=c.competency_id where c.lesson_id=new.lesson_id and c.revision_id=new.revision_id and c.competency_id=(new.question->>'competencyId')::uuid and e.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Revision-linked competency alignment required'; end if;
  if not exists(select 1 from public.bloom_cognitive_levels b where b.id=(new.question->>'bloomLevelId')::uuid) then raise exception 'Cognitive classification required'; end if;
 end if;
 return new;
end $$;

create or replace function public.transition_question_quality(p_id uuid,p_expected integer,p_action text,p_actor uuid default null,p_report jsonb default null,p_note text default null,p_checklist jsonb default null)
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
  if p_action in ('approve','publish') and (q.author_id is null or q.author_id=p_actor or (p_action='publish' and q.author_id=q.approved_by)) then
    raise exception 'Author attribution and independent review are required';
  end if;
  if p_action='publish' then perform pg_advisory_xact_lock(hashtextextended(q.fingerprint,0)); end if;
  update public.question_quality_versions set state=target,state_version=state_version+1,last_actor=p_actor,review_note=p_note,
  approved_by=case when p_action='approve' then p_actor else approved_by end,
  approval_checklist=case when p_action='approve' then p_checklist else approval_checklist end where id=q.id;
 else raise exception 'Invalid review action'; end if;
 return jsonb_build_object('ok',true,'state',target);
end $$;

create or replace function public.create_lesson_practice(p_lesson_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_owner uuid:=auth.uid(); v_lesson record; v_revision record; v_checks jsonb; v_title text; v_coverage text;
        v_session_id uuid; v_job_id uuid; v_question_id uuid; v_check record; v_question_type text;
        v_payload jsonb; v_answer_payload jsonb; v_count integer:=0;
begin
 if v_owner is null then raise exception 'Authentication required'; end if;
 select l.* into v_lesson from public.learning_lessons l join public.learning_modules m on m.id=l.module_id
 where l.id=p_lesson_id and l.status='published' and l.verification_status='verified' and m.status='published';
 if not found then raise exception 'Published lesson unavailable'; end if;
 select r.* into v_revision from public.lesson_revisions r where r.lesson_id=p_lesson_id and r.version=v_lesson.source_version and r.revision_status='published';
 if not found then raise exception 'Current published lesson revision unavailable'; end if;
 v_checks:=v_revision.content_snapshot->'knowledge_checks'; v_title:=coalesce(v_revision.content_snapshot->>'title',v_lesson.title);
 if v_checks is null or jsonb_typeof(v_checks)<>'array' or jsonb_array_length(v_checks)=0 then raise exception 'Current revision has no pre-authored knowledge checks'; end if;
 select c.title into v_coverage from public.learning_modules m join public.learning_coverage_areas c on c.id=m.coverage_area_id where m.id=v_lesson.module_id;
 insert into public.review_sessions(owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,personal_notes,coverage_summary)
 values(v_owner,'Practice: '||v_title,'saved','quiz','{multiple_choice,true_false,identification,multiple_response,conceptual,situational}',0,0,'mixed',false,null,'english',null,'Built-in lesson • '||coalesce(v_coverage,v_title)||' • revision '||v_revision.version) returning id into v_session_id;
 insert into public.review_session_lesson_sources(owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
 values(v_owner,v_session_id,v_lesson.id,v_revision.id,jsonb_build_object('lesson_id',v_lesson.id,'lesson_title',v_title,'revision_id',v_revision.id,'revision_version',v_revision.version,'source_version',v_lesson.source_version,'provenance','built-in-lesson'));
 insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
 values(v_owner,v_session_id,'ready','quiz',1,0,'mixed','english',md5(v_lesson.id::text||v_revision.id::text),md5(v_lesson.id::text||v_revision.id::text),'{}','pre-authored','lesson-revision-'||v_revision.version,timezone('utc',now())) returning id into v_job_id;
 for v_check in select * from jsonb_to_recordset(v_checks) as c(type text,prompt text,options jsonb,answer jsonb,explanation text) loop
  v_count:=v_count+1;
  v_question_type:=case v_check.type when 'multiple_choice' then 'multiple_choice' when 'true_false' then 'true_false' when 'identification' then 'identification' when 'multiple_response' then 'multiple_response' when 'conceptual' then 'conceptual' when 'situational' then 'situational' else 'conceptual' end;
  v_payload:=jsonb_build_object('id','lesson-'||v_lesson.id||'-'||v_count,'type',v_question_type,'question',coalesce(v_check.prompt,''),'difficulty','mixed','sourceLessonIds',jsonb_build_array(v_lesson.id),'revisionIds',jsonb_build_array(v_revision.id),'aiGenerated',false);
  if v_check.options is not null then v_payload:=v_payload||jsonb_build_object('options',v_check.options); end if;
  insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,ai_generated,ambiguous,source_version)
  values(v_owner,v_job_id,v_session_id,v_question_type,v_payload,'{}','{}','easy',false,false,'lesson:'||v_lesson.id||':revision:'||v_revision.version) returning id into v_question_id;
  v_answer_payload:=jsonb_build_object('correctAnswer',v_check.answer,'explanation',coalesce(v_check.explanation,''),'gradingStatus','protected');
  if v_check.answer is not null and jsonb_typeof(v_check.answer)='array' then v_answer_payload:=v_answer_payload||jsonb_build_object('correctAnswers',v_check.answer); end if;
  insert into public.generated_question_answers(owner_id,question_id,answer_payload) values(v_owner,v_question_id,v_answer_payload);
 end loop;
 update public.review_sessions set objective_count=v_count,objective_types=(select array_agg(distinct type) from jsonb_to_recordset(v_checks) as c(type text)) where id=v_session_id and owner_id=v_owner;
 update public.ai_generation_jobs set objective_count=v_count where id=v_job_id and owner_id=v_owner;
 return jsonb_build_object('ok',true,'sessionId',v_session_id,'questionCount',v_count);
exception when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end $$;
revoke all on function public.create_lesson_practice(uuid) from public,anon;
grant execute on function public.create_lesson_practice(uuid) to authenticated;

create or replace function public.create_lesson_selection_practice(p_lesson_ids uuid[])
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_owner uuid:=auth.uid(); v_lesson_ids uuid[]; v_lesson_count integer; v_session_id uuid; v_job_id uuid;
        v_revision record; v_lesson record; v_check record; v_question_id uuid; v_question_type text;
        v_payload jsonb; v_answer_payload jsonb; v_count integer:=0; v_subject record; v_coverage record; v_checks jsonb; v_title text;
begin
 if v_owner is null then raise exception 'Authentication required'; end if;
 if p_lesson_ids is null or cardinality(p_lesson_ids)=0 then raise exception 'Select at least one published lesson'; end if;
 if exists(select 1 from unnest(p_lesson_ids) requested(id) where not exists(
   select 1 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id
   join public.lesson_revisions r on r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published'
   where l.id=requested.id and l.status='published' and l.verification_status='verified' and m.status='published')) then
   raise exception 'One or more selected lesson sources are not currently published';
 end if;
 select array_agg(distinct id) into v_lesson_ids from unnest(p_lesson_ids) id;
 select count(*) into v_lesson_count from unnest(v_lesson_ids);
 select s.id,s.official_name,c.id coverage_id,c.title coverage_title into v_subject
 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
 where l.id=v_lesson_ids[1];
 insert into public.review_sessions(owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,personal_notes,coverage_summary)
 values(v_owner,'Practice: Built-in Lesson Selection','saved','quiz','{multiple_choice,true_false,identification,multiple_response,conceptual,situational}',0,0,'mixed',false,null,'english',null,v_subject.official_name||' • '||v_lesson_count||' selected lessons • revision-provenance selection') returning id into v_session_id;
 insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
 values(v_owner,v_session_id,'ready','quiz',1,0,'mixed','english',md5(array_to_string(v_lesson_ids,'|')),md5(array_to_string(v_lesson_ids,'|')),'{}','pre-authored','lesson-selection-v1',timezone('utc',now())) returning id into v_job_id;
 for v_lesson in select l.* from public.learning_lessons l where l.id=any(v_lesson_ids) loop
  select r.* into v_revision from public.lesson_revisions r where r.lesson_id=v_lesson.id and r.version=v_lesson.source_version and r.revision_status='published';
  if not found then raise exception 'Current published lesson revision unavailable'; end if;
  v_checks:=v_revision.content_snapshot->'knowledge_checks'; v_title:=coalesce(v_revision.content_snapshot->>'title',v_lesson.title);
  if v_checks is null or jsonb_typeof(v_checks)<>'array' or jsonb_array_length(v_checks)=0 then continue; end if;
  select c.title coverage_title,c.id coverage_id,s.id subject_id,s.official_name subject_label into v_coverage
  from public.learning_modules m join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id where m.id=v_lesson.module_id;
  insert into public.review_session_lesson_sources(owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
  values(v_owner,v_session_id,v_lesson.id,v_revision.id,jsonb_build_object('lesson_id',v_lesson.id,'lesson_title',v_title,'revision_id',v_revision.id,'revision_version',v_revision.version,'source_version',v_lesson.source_version,'provenance','built-in-lesson','subject_id',v_coverage.subject_id,'subject_label',v_coverage.subject_label,'coverage_area_id',v_coverage.coverage_id,'coverage_title',v_coverage.coverage_title));
  for v_check in select * from jsonb_to_recordset(v_checks) as c(type text,prompt text,options jsonb,answer jsonb,explanation text) loop
   v_count:=v_count+1;
   v_question_type:=case v_check.type when 'multiple_choice' then 'multiple_choice' when 'true_false' then 'true_false' when 'identification' then 'identification' when 'multiple_response' then 'multiple_response' when 'conceptual' then 'conceptual' when 'situational' then 'situational' else 'conceptual' end;
   v_payload:=jsonb_build_object('id','lesson-selection-'||v_lesson.id||'-'||v_count,'type',v_question_type,'question',coalesce(v_check.prompt,''),'difficulty','mixed','sourceLessonIds',jsonb_build_array(v_lesson.id),'revisionIds',jsonb_build_array(v_revision.id),'aiGenerated',false,'subjectLabel',v_coverage.subject_label,'subjectReference',v_coverage.subject_label,'blueprintSubjectId',v_coverage.subject_id,'coverageAreaId',v_coverage.coverage_id,'coverageTitle',v_coverage.coverage_title);
   if v_check.options is not null then v_payload:=v_payload||jsonb_build_object('options',v_check.options); end if;
   insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,ai_generated,ambiguous,source_version,blueprint_subject_id,competency_id)
   values(v_owner,v_job_id,v_session_id,v_question_type,v_payload,'{}','{}','easy',false,false,'lesson:'||v_lesson.id||':revision:'||v_revision.version,v_coverage.subject_id,null) returning id into v_question_id;
   v_answer_payload:=jsonb_build_object('correctAnswer',v_check.answer,'explanation',coalesce(v_check.explanation,''),'gradingStatus','protected');
   if v_check.answer is not null and jsonb_typeof(v_check.answer)='array' then v_answer_payload:=v_answer_payload||jsonb_build_object('correctAnswers',v_check.answer); end if;
   insert into public.generated_question_answers(owner_id,question_id,answer_payload) values(v_owner,v_question_id,v_answer_payload);
  end loop;
 end loop;
 if v_count=0 then raise exception 'No pre-authored questions available'; end if;
 update public.review_sessions set objective_count=v_count where id=v_session_id and owner_id=v_owner;
 update public.ai_generation_jobs set objective_count=v_count where id=v_job_id and owner_id=v_owner;
 return jsonb_build_object('ok',true,'sessionId',v_session_id,'questionCount',v_count,'subjectLabel',v_subject.official_name);
exception when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end $$;
revoke all on function public.create_lesson_selection_practice(uuid[]) from public,anon;
grant execute on function public.create_lesson_selection_practice(uuid[]) to authenticated;

create or replace function public.read_adaptive_bundle(p_owner uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if current_user<>'service_role' or p_owner is null then raise exception 'Trusted owner context required'; end if;
 if (select count(*) from public.assessment_attempt_questions where owner_id=p_owner)>10000 then raise exception 'Adaptive evidence capacity exceeded; no partial mastery report allowed'; end if;
 select jsonb_build_object(
 'asOf',now(),'syntheticOwner',exists(select 1 from public.adaptive_test_owners where owner_id=p_owner),
 'events',(select coalesce(jsonb_agg(e order by e->>'at',e->>'id'),'[]'::jsonb) from (
 select jsonb_build_object('id',q.id,'attemptId',q.attempt_id,'identity',md5(public.question_quality_normalized_identity(jsonb_build_object('type',q.question_type,'prompt',coalesce(q.question_payload->>'question',q.question_payload->>'prompt'),'options',q.question_payload->'options'))),
 'revisionIds',coalesce(q.question_payload->'revisionIds','[]'::jsonb),'at',a.submitted_at,'outcome',case when q.question_type='essay' then case when ee.evaluation_status in ('pending','failed') then 'pending' else 'ungraded' end when s.answered=false then 'unanswered' when s.is_correct=true then 'correct' when s.is_correct=false and s.answered then 'incorrect' else 'ungraded' end,
 'subjectId',q.blueprint_subject_id,'coverageId',q.coverage_area_id,'competencyId',q.competency_id,'bloomId',q.bloom_level_id,'lessonIds',coalesce(q.question_payload->'sourceLessonIds','[]'::jsonb),
 'synthetic',exists(select 1 from public.adaptive_test_owners where owner_id=p_owner) or coalesce(j.provider in ('mock','test_mock') or j.model ilike '%mock%' or q.question_payload->>'synthetic'='true' or qa.test_owner is not null,false),
 'mode',a.mode_code,'source',case when m.attempt_id is not null then 'mock_examination' when j.model='mistake-retry-v1' then 'mistake_retry' when j.provider='pre-authored' then 'curriculum_practice' else 'regular_assessment' end) e
 from public.assessment_attempt_questions q join public.assessment_attempts a on a.id=q.attempt_id and a.owner_id=q.owner_id
 left join public.assessment_objective_scores s on s.attempt_question_id=q.id and s.owner_id=q.owner_id left join public.assessment_essay_evaluations ee on ee.attempt_question_id=q.id and ee.owner_id=q.owner_id
 left join public.generated_questions g on g.id=q.generated_question_id and g.owner_id=q.owner_id left join public.ai_generation_jobs j on j.id=g.job_id and j.owner_id=q.owner_id
 left join public.mock_examinations m on m.attempt_id=a.id and m.owner_id=q.owner_id left join public.question_quality_versions qa on qa.id::text=q.question_payload->>'qaQuestionId'
 where q.owner_id=p_owner and a.status in ('submitted','expired') and a.submitted_at is not null) events),
 'subjects',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.official_name,'weight',w.weight_percentage) order by w.sort_order),'[]'::jsonb) from public.rating_policy_subject_weights w join public.rating_policies p on p.id=w.policy_id and p.status='active' join public.exam_blueprint_subjects s on s.id=w.blueprint_subject_id),
 'coverage',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',title,'subjectId',blueprint_subject_id)),'[]'::jsonb) from public.learning_coverage_areas),
 'competencies',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',title,'subjectId',blueprint_subject_id)),'[]'::jsonb) from public.exam_competencies),
 'blooms',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',level_name)),'[]'::jsonb) from public.bloom_cognitive_levels),
 'lessons',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'label',l.title,'subjectId',c.blueprint_subject_id,'coverageId',c.id,'href','/library/'||s.subject_code||'/'||c.slug||'/'||l.slug,'competencyIds',(select coalesce(jsonb_agg(x.competency_id),'[]'::jsonb) from public.competency_lesson_mappings x join public.lesson_revisions r on r.id=x.revision_id and r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published' where x.lesson_id=l.id)) order by l.title,l.id),'[]'::jsonb)
 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id and m.status='published' join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
 where l.status='published' and l.verification_status='verified' and exists(select 1 from public.lesson_revisions r where r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published')),
 'flashcards',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'deckId',f.deck_id,'title',d.title,'dueAt',f.due_at,'outcome',f.last_outcome,'lessonId',f.source_lesson_id) order by f.due_at,f.id),'[]'::jsonb)
 from public.flashcards f join public.flashcard_decks d on d.id=f.deck_id and d.owner_id=f.owner_id where f.owner_id=p_owner and (f.source_lesson_id is null or exists(
 select 1 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.lesson_revisions r on r.id=f.source_lesson_revision_id and r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published'
 where l.id=f.source_lesson_id and l.status='published' and l.verification_status='verified' and m.status='published'))),
 'flashcardHistory',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'cardId',card_id,'outcome',outcome,'at',reviewed_at) order by reviewed_at),'[]'::jsonb) from public.flashcard_review_history where owner_id=p_owner),
 'lessonProgress',(select coalesce(jsonb_agg(jsonb_build_object('lessonId',lesson_id,'completed',completed,'at',updated_at)),'[]'::jsonb) from public.user_lesson_progress where owner_id=p_owner),
 'notes',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title)),'[]'::jsonb) from public.smart_notes where owner_id=p_owner and status='approved'),
 'eligible',(select count(*) from public.mock_exam_question_bank where test_owner is null),'plan',(select to_jsonb(p) from public.study_plans p where owner_id=p_owner),
 'revision',coalesce((select revision from public.adaptive_plan_state where owner_id=p_owner),0),'items',(select coalesce(jsonb_agg(to_jsonb(i) order by scheduled_on,created_at,id),'[]'::jsonb) from public.adaptive_plan_items i where owner_id=p_owner),
 'history',(select coalesce(jsonb_agg(to_jsonb(h) order by revision desc),'[]'::jsonb) from (select * from public.adaptive_plan_history where owner_id=p_owner order by revision desc limit 100) h)) into result;
 return result;
end $$;
revoke all on function public.read_adaptive_bundle(uuid) from public,anon,authenticated;
grant execute on function public.read_adaptive_bundle(uuid) to service_role;
