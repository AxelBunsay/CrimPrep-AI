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
  v_coverage text;
  v_session_id uuid;
  v_job_id uuid;
  v_question_id uuid;
  v_check record;
  v_question_type text;
  v_payload jsonb;
  v_answer_payload jsonb;
  v_count integer := 0;
begin
  if v_owner is null then
    raise exception 'Authentication required';
  end if;

  select l.* into v_lesson
  from public.learning_lessons l
  where l.id=p_lesson_id and l.status='published' and l.verification_status='verified';
  if not found then
    raise exception 'Published lesson unavailable';
  end if;

  select lr.* into v_revision
  from public.lesson_revisions lr
  where lr.lesson_id=p_lesson_id and lr.revision_status='published'
  order by lr.version desc limit 1;
  if not found then
    raise exception 'Published lesson revision unavailable';
  end if;

  select c.title into v_coverage
  from public.learning_modules m
  join public.learning_coverage_areas c on c.id=m.coverage_area_id
  where m.id=v_lesson.module_id;

  insert into public.review_sessions
    (owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,personal_notes,coverage_summary)
  values
    (v_owner,'Practice: '||v_lesson.title,'saved','quiz','{multiple_choice,true_false,identification,multiple_response,conceptual,situational}',0,0,'mixed',false,null,'english',null,
     'Built-in lesson • '||coalesce(v_coverage,v_lesson.title)||' • revision '||v_revision.version)
  returning id into v_session_id;

  insert into public.review_session_lesson_sources
    (owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
  values
    (v_owner,v_session_id,v_lesson.id,v_revision.id,
     jsonb_build_object('lesson_id',v_lesson.id,'lesson_title',v_lesson.title,'revision_id',v_revision.id,'revision_version',v_revision.version,'source_version',v_lesson.source_version,'provenance','built-in-lesson'));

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
      'aiGenerated',false
    );
    if v_check.options is not null then
      v_payload := v_payload || jsonb_build_object('options',v_check.options);
    end if;

    insert into public.generated_questions
      (owner_id,job_id,review_session_id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,ai_generated,ambiguous,source_version)
    values
      (v_owner,v_job_id,v_session_id,v_question_type,v_payload,'{}','{}','easy',false,false,'lesson:'||v_lesson.id||':revision:'||v_revision.version)
    returning id into v_question_id;

    v_answer_payload := jsonb_build_object('correctAnswer',v_check.answer,'explanation',coalesce(v_check.explanation,''),'gradingStatus','protected');
    if v_check.answer is not null and jsonb_typeof(v_check.answer)='array' then
      v_answer_payload := v_answer_payload || jsonb_build_object('correctAnswers',v_check.answer);
    end if;

    insert into public.generated_question_answers (owner_id,question_id,answer_payload)
    values (v_owner,v_question_id,v_answer_payload);
  end loop;

  if v_count=0 then
    delete from public.review_sessions where id=v_session_id and owner_id=v_owner;
    raise exception 'Lesson has no pre-authored knowledge checks';
  end if;

  update public.review_sessions
  set objective_count=v_count,
      objective_types=(select array_agg(distinct type) from jsonb_to_recordset(v_lesson.knowledge_checks) as c(type text))
  where id=v_session_id and owner_id=v_owner;

  update public.ai_generation_jobs
  set objective_count=v_count
  where id=v_job_id and owner_id=v_owner;

  return jsonb_build_object('ok',true,'sessionId',v_session_id,'questionCount',v_count);
exception
  when others then
    return jsonb_build_object('ok',false,'error',sqlerrm);
end;
$$;

revoke all on function public.create_lesson_practice(uuid) from public, anon;
grant execute on function public.create_lesson_practice(uuid) to authenticated;
