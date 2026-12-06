create or replace function public.create_lesson_selection_practice(p_lesson_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
 v_owner uuid:=auth.uid();
 v_lesson_ids uuid[]:=array(select distinct id from unnest(p_lesson_ids) id join public.learning_lessons l on l.id=id and l.status='published' and l.verification_status='verified');
 v_lesson_count integer;
 v_session_id uuid;
 v_job_id uuid;
 v_revision record;
 v_lesson record;
 v_check record;
 v_question_id uuid;
 v_question_type text;
 v_payload jsonb;
 v_answer_payload jsonb;
 v_count integer:=0;
 v_subject record;
 v_coverage record;
begin
 if v_owner is null then raise exception 'Authentication required'; end if;
 if coalesce(array_length(v_lesson_ids,1),0)=0 then raise exception 'Select at least one published lesson'; end if;

 select s.id,s.official_name,c.id coverage_id,c.title coverage_title
 into v_subject
 from public.learning_lessons l
 join public.learning_modules m on m.id=l.module_id
 join public.learning_coverage_areas c on c.id=m.coverage_area_id
 join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
 where l.id=v_lesson_ids[1];

 insert into public.review_sessions(owner_id,title,status,format,objective_types,objective_count,essay_count,difficulty,timed,time_limit_minutes,language,personal_notes,coverage_summary)
 values(v_owner,'Practice: Built-in Lesson Selection','saved','quiz','{multiple_choice,true_false,identification,multiple_response,conceptual,situational}',0,0,'mixed',false,null,'english',null,
       v_subject.official_name||' • '||coalesce(v_coverage.coverage_title,array_length(v_lesson_ids,1)::text||' selected lessons')||' • revision-provenance selection')
 returning id into v_session_id;

 insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint,allowed_source_chunk_ids,provider,model,completed_at)
 values(v_owner,v_session_id,'ready','quiz',1,0,'mixed','english',md5(array_to_string(v_lesson_ids,'|')),md5(array_to_string(v_lesson_ids,'|')),'{}','pre-authored','lesson-selection-v1',timezone('utc',now()))
 returning id into v_job_id;

 for v_lesson in select l.* from public.learning_lessons l where l.id=any(v_lesson_ids)
 loop
   select lr.* into v_revision from public.lesson_revisions lr where lr.lesson_id=v_lesson.id and lr.revision_status='published' order by lr.version desc limit 1;
   if not found then continue; end if;

   select c.title coverage_title,c.id coverage_id,s.id subject_id,s.official_name subject_label
   into v_coverage
   from public.learning_modules m join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
   where m.id=v_lesson.module_id;

   insert into public.review_session_lesson_sources(owner_id,review_session_id,lesson_id,revision_id,source_snapshot)
   values(v_owner,v_session_id,v_lesson.id,v_revision.id,jsonb_build_object('lesson_id',v_lesson.id,'lesson_title',v_lesson.title,'revision_id',v_revision.id,'revision_version',v_revision.version,'source_version',v_lesson.source_version,'provenance','built-in-lesson','subject_id',v_coverage.subject_id,'subject_label',v_coverage.subject_label,'coverage_area_id',v_coverage.coverage_id,'coverage_title',v_coverage.coverage_title));

   for v_check in select * from jsonb_to_recordset(v_lesson.knowledge_checks) as c(type text,prompt text,options jsonb,answer jsonb,explanation text)
   loop
     v_count:=v_count+1;
     v_question_type:=case v_check.type
       when 'multiple_choice' then 'multiple_choice'
       when 'true_false' then 'true_false'
       when 'identification' then 'identification'
       when 'multiple_response' then 'multiple_response'
       when 'conceptual' then 'conceptual'
       when 'situational' then 'situational'
       else 'conceptual'
     end;
     v_payload:=jsonb_build_object('id','lesson-selection-'||v_lesson.id||'-'||v_count,'type',v_question_type,'question',coalesce(v_check.prompt,''),'difficulty','mixed','sourceLessonIds',jsonb_build_array(v_lesson.id),'revisionIds',jsonb_build_array(v_revision.id),'aiGenerated',false,'subjectLabel',v_coverage.subject_label,'subjectReference',v_coverage.subject_label,'blueprintSubjectId',v_coverage.subject_id,'coverageAreaId',v_coverage.coverage_id,'coverageTitle',v_coverage.coverage_title);
     if v_check.options is not null then v_payload:=v_payload||jsonb_build_object('options',v_check.options); end if;
     insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,source_chunk_ids,pdf_pages,difficulty,ai_generated,ambiguous,source_version,blueprint_subject_id,competency_id)
     values(v_owner,v_job_id,v_session_id,v_question_type,v_payload,'{}','{}','easy',false,false,'lesson:'||v_lesson.id||':revision:'||v_revision.version,v_coverage.subject_id,null)
     returning id into v_question_id;
     v_answer_payload:=jsonb_build_object('correctAnswer',v_check.answer,'explanation',coalesce(v_check.explanation,''),'gradingStatus','protected');
     if v_check.answer is not null and jsonb_typeof(v_check.answer)='array' then v_answer_payload:=v_answer_payload||jsonb_build_object('correctAnswers',v_check.answer); end if;
     insert into public.generated_question_answers(owner_id,question_id,answer_payload) values(v_owner,v_question_id,v_answer_payload);
   end loop;
 end loop;

 if v_count=0 then delete from public.review_sessions where id=v_session_id and owner_id=v_owner; raise exception 'No pre-authored questions available'; end if;
 update public.review_sessions set objective_count=v_count where id=v_session_id and owner_id=v_owner;
 update public.ai_generation_jobs set objective_count=v_count where id=v_job_id and owner_id=v_owner;
 return jsonb_build_object('ok',true,'sessionId',v_session_id,'questionCount',v_count,'subjectLabel',v_subject.official_name);
exception when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end;
$$;
revoke all on function public.create_lesson_selection_practice(uuid[]) from public,anon;
grant execute on function public.create_lesson_selection_practice(uuid[]) to authenticated;
