create or replace function public.create_lesson_practice(p_lesson_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_lesson record;
  v_revision record;
  v_module record;
  v_coverage record;
  v_subject record;
  v_session_id uuid;
  v_job_id uuid;
  v_question_id uuid;
  v_check record;
  v_question_type text;
  v_payload jsonb;
  v_answer_payload jsonb;
  v_count integer := 0;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;

  select l.* into v_lesson
  from public.learning_lessons l
  where l.id=p_lesson_id and l.status='published' and l.verification_status='verified';
  if not found then raise exception 'Published lesson unavailable'; end if;

  select lr.* into v_revision
  from public.lesson_revisions lr
  where lr.lesson_id=p_lesson_id and lr.revision_status='published'
  order by lr.version desc limit 1;
  if not found then raise exception 'Published lesson revision unavailable'; end if;

  select m.*, c.title as coverage_title, c.id as coverage_id,
         s.id as subject_id, s.subject_code, s.official_name
  into v_module
  from public.learning_modules m
  join public.learning_coverage_areas c on c.id=m.coverage_area_id
  join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
  where m.id=v_lesson.module_id;
  if not found then raise exception 'Official subject mapping unavailable'; end if;

  insert into public.review_sessions
    (owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,personal_notes,coverage_summary)
  values
    (v_owner,'Practice: '||v_lesson.title,'saved','quiz','{multiple_choice,true_false,identification,multiple_response,conceptual,situational}',0,0,'mixed',false,null,'english',null,
     v_module.official_name||' • '||v_module.coverage_title||' • revision '||v_revision.version)
  returning id into v_session_id;

  insert into public.review_session_lesson_sources
    (owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
  values
    (v_owner,v_session_id,v_lesson.id,v_revision.id,
     jsonb_build_object('lesson_id',v_lesson.id,'lesson_title',v_lesson.title,'revision_id',v_revision.id,'revision_version',v_revision.version,'source_version',v_lesson.source_version,'provenance','built-in-lesson','subject_id',v_module.subject_id,'subject_label',v_module.official_name,'coverage_area_id',v_module.coverage_id,'coverage_title',v_module.coverage_title));

  insert into public.ai_generation_jobs
    (owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
  values
    (v_owner,v_session_id,'ready','quiz',1,0,'mixed','english',md5(v_lesson.id::text||v_revision.id::text),md5(v_lesson.id::text||v_revision.id::text),'{}','pre-authored','lesson-revision-'||v_revision.version,timezone('utc',now()))
  returning id into v_job_id;

  for v_check in select * from jsonb_to_recordset(v_lesson.knowledge_checks) as c(type text,prompt text,options jsonb,answer jsonb,explanation text)
  loop
    v_count := v_count+1;
    v_question_type := case v_check.type
      when 'multiple_choice' then 'multiple_choice'
      when 'true_false' then 'true_false'
      when 'identification' then 'identification'
      when 'multiple_response' then 'multiple_response'
      when 'conceptual' then 'conceptual'
      when 'situational' then 'situational'
      else 'conceptual'
    end;

    v_payload := jsonb_build_object(
      'id','lesson-'||v_lesson.id||'-'||v_count,
      'type',v_question_type,
      'question',coalesce(v_check.prompt,''),
      'difficulty','mixed',
      'sourceLessonIds',jsonb_build_array(v_lesson.id),
      'revisionIds',jsonb_build_array(v_revision.id),
      'aiGenerated',false,
      'subjectLabel',v_module.official_name,
      'subjectReference',v_module.official_name,
      'blueprintSubjectId',v_module.subject_id,
      'coverageAreaId',v_module.coverage_id,
      'coverageTitle',v_module.coverage_title
    );
    if v_check.options is not null then v_payload := v_payload || jsonb_build_object('options',v_check.options); end if;

    insert into public.generated_questions
      (owner_id,job_id,review_session_id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,ai_generated,ambiguous,source_version,blueprint_subject_id,competency_id)
    values
      (v_owner,v_job_id,v_session_id,v_question_type,v_payload,'{}','{}','easy',false,false,'lesson:'||v_lesson.id||':revision:'||v_revision.version,v_module.subject_id,null)
    returning id into v_question_id;

    v_answer_payload := jsonb_build_object('correctAnswer',v_check.answer,'explanation',coalesce(v_check.explanation,''),'gradingStatus','protected');
    if v_check.answer is not null and jsonb_typeof(v_check.answer)='array' then v_answer_payload := v_answer_payload || jsonb_build_object('correctAnswers',v_check.answer); end if;
    insert into public.generated_question_answers (owner_id,question_id,answer_payload) values (v_owner,v_question_id,v_answer_payload);
  end loop;

  if v_count=0 then delete from public.review_sessions where id=v_session_id and owner_id=v_owner; raise exception 'Lesson has no pre-authored knowledge checks'; end if;

  update public.review_sessions set objective_count=v_count,
    objective_types=(select array_agg(distinct type) from jsonb_to_recordset(v_lesson.knowledge_checks) as c(type text))
  where id=v_session_id and owner_id=v_owner;
  update public.ai_generation_jobs set objective_count=v_count where id=v_job_id and owner_id=v_owner;

  return jsonb_build_object('ok',true,'sessionId',v_session_id,'questionCount',v_count,'subjectId',v_module.subject_id,'subjectLabel',v_module.official_name,'coverageAreaId',v_module.coverage_id);
exception
  when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end;
$$;

revoke all on function public.create_lesson_practice(uuid) from public, anon;
grant execute on function public.create_lesson_practice(uuid) to authenticated;

create or replace function public.start_assessment_attempt(
  p_owner_id uuid,
  p_review_session_id uuid,
  p_mode_code text,
  p_duration_seconds integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  session_owner uuid;
  ready_job_id uuid;
  new_attempt_id uuid;
  question_total integer;
  key_total integer;
  v_started_at timestamptz;
  deadline_at timestamptz;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_mode_code not in ('learning', 'exam') then
    return jsonb_build_object('ok', false, 'error', 'invalid_mode');
  end if;
  if p_mode_code = 'exam' and (p_duration_seconds is null or p_duration_seconds not between 60 and 21600) then
    return jsonb_build_object('ok', false, 'error', 'invalid_duration');
  end if;

  select owner_id into session_owner from public.review_sessions where id=p_review_session_id;
  if session_owner is distinct from p_owner_id then return jsonb_build_object('ok',false,'error','session_not_owned'); end if;

  select id into ready_job_id from public.ai_generation_jobs
  where review_session_id=p_review_session_id and owner_id=p_owner_id and status='ready'
  order by completed_at desc nulls last, created_at desc limit 1;
  if ready_job_id is null then return jsonb_build_object('ok',false,'error','ready_question_set_required'); end if;

  if exists (
    select 1 from public.generated_questions q
    where q.job_id=ready_job_id and q.owner_id=p_owner_id
      and not exists (select 1 from public.generated_question_answers a where a.question_id=q.id and a.owner_id=p_owner_id)
  ) then return jsonb_build_object('ok',false,'error','complete_answer_key_required'); end if;

  insert into public.assessment_attempts(owner_id,review_session_id,mode_code)
  values (p_owner_id,p_review_session_id,p_mode_code)
  returning id,started_at into new_attempt_id,v_started_at;

  insert into public.assessment_attempt_questions (
    attempt_id,owner_id,generated_question_id,question_order,question_type,question_payload,
    subject_label,blueprint_subject_id,competency_id,possible_points
  )
  select new_attempt_id,p_owner_id,q.id,
    row_number() over (order by q.created_at,q.id)::integer,
    q.question_type,q.question_payload,
    coalesce(
      s.official_name,
      q.question_payload->>'subjectLabel',
      q.question_payload->>'subjectReference',
      'Unassigned subject'),
    coalesce(q.blueprint_subject_id,(q.question_payload->>'blueprintSubjectId')::uuid),
    null,
    case when q.question_type='essay' then 100 else 1 end
  from public.generated_questions q
  left join public.exam_blueprint_subjects s on s.id=q.blueprint_subject_id
  where q.job_id=ready_job_id and q.owner_id=p_owner_id;
  get diagnostics question_total=row_count;

  if question_total=0 then
    delete from public.assessment_attempts where id=new_attempt_id and owner_id=p_owner_id;
    return jsonb_build_object('ok',false,'error','question_set_empty');
  end if;

  insert into public.assessment_attempt_answer_keys
    (attempt_question_id,attempt_id,owner_id,generated_question_id,answer_payload)
  select aq.id,new_attempt_id,p_owner_id,aq.generated_question_id,answer.answer_payload
  from public.assessment_attempt_questions aq
  join public.generated_question_answers answer on answer.question_id=aq.generated_question_id and answer.owner_id=p_owner_id
  where aq.attempt_id=new_attempt_id and aq.owner_id=p_owner_id;
  get diagnostics key_total=row_count;
  if key_total<>question_total then
    delete from public.assessment_attempts where id=new_attempt_id and owner_id=p_owner_id;
    return jsonb_build_object('ok',false,'error','complete_answer_key_required');
  end if;

  if p_mode_code='exam' then
    deadline_at:=v_started_at+(p_duration_seconds||' seconds')::interval;
    insert into public.assessment_timers(attempt_id,owner_id,duration_seconds,started_at,deadline_at)
    values(new_attempt_id,p_owner_id,p_duration_seconds,v_started_at,deadline_at);
  end if;

  insert into public.assessment_summaries(attempt_id,owner_id) values(new_attempt_id,p_owner_id);
  return jsonb_build_object('ok',true,'attemptId',new_attempt_id,'questionCount',question_total,'mode',p_mode_code);
end;
$$;

revoke all on function public.start_assessment_attempt(uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.start_assessment_attempt(uuid,uuid,text,integer) to service_role;
