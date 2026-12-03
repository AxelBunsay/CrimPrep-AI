begin;

do $$
declare
  owner_a uuid;
  owner_b uuid;
  subject_a uuid;
  subject_b uuid;
  review_a uuid;
  review_b uuid;
  job_a uuid;
  job_b uuid;
  question_a uuid;
  question_b uuid;
  attempt_a uuid;
  attempt_b uuid;
  attempt_question_a uuid;
  attempt_question_b uuid;
  repetition_a uuid;
  repetition_b uuid;
  plan_a uuid;
  plan_b uuid;
  source_day uuid;
  collision_day uuid;
  weak_subject_snapshot uuid;
  insufficient_subject_snapshot uuid;
  result jsonb;
  first_result jsonb;
  second_result jsonb;
  cycle_key_a text;
  cycle_key_a_next text;
  duplicate_count integer;
  expected_pending_count integer;
begin
  select id into owner_a
  from auth.users
  where lower(email) = 'owner-a@example.test';
  select id into owner_b
  from auth.users
  where lower(email) = 'owner-b@example.test';
  if owner_a is null or owner_b is null or owner_a = owner_b then
    raise exception '18/18 check 1 failed: exact synthetic owners owner-a/owner-b not resolved';
  end if;

  insert into public.subjects(owner_id,name,description)
  values(owner_a,'Phase9 Weak Subject A','rollback-only')
  returning id into subject_a;
  insert into public.subjects(owner_id,name,description)
  values(owner_b,'Phase9 Overdue Subject B','rollback-only')
  returning id into subject_b;

  insert into public.review_sessions(owner_id,title,status,format,difficulty,language,coverage_summary)
  values(owner_a,'Phase9 incremental A','draft','quiz','intermediate','english','Synthetic fixture')
  returning id into review_a;
  insert into public.review_sessions(owner_id,title,status,format,difficulty,language,coverage_summary)
  values(owner_b,'Phase9 incremental B','draft','quiz','intermediate','english','Synthetic fixture')
  returning id into review_b;

  insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint)
  values(owner_a,review_a,'ready','quiz',1,0,'intermediate','english','phase9-incremental-a','phase9-incremental-a')
  returning id into job_a;
  insert into public.ai_generation_jobs(owner_id,review_session_id,status,format,objective_count,essay_count,difficulty,language,source_fingerprint,configuration_fingerprint)
  values(owner_b,review_b,'ready','quiz',1,0,'intermediate','english','phase9-incremental-b','phase9-incremental-b')
  returning id into job_b;

  insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,difficulty)
  values(owner_a,job_a,review_a,'identification','{"question":"Synthetic weak question"}','intermediate')
  returning id into question_a;
  insert into public.generated_questions(owner_id,job_id,review_session_id,question_type,question_payload,difficulty)
  values(owner_b,job_b,review_b,'identification','{"question":"Synthetic overdue question"}','intermediate')
  returning id into question_b;

  insert into public.assessment_attempts(owner_id,review_session_id,mode_code,status,submitted_at,submission_reason)
  values(owner_a,review_a,'learning','submitted',clock_timestamp(),'manual')
  returning id into attempt_a;
  insert into public.assessment_attempts(owner_id,review_session_id,mode_code,status,submitted_at,submission_reason)
  values(owner_b,review_b,'exam','submitted',clock_timestamp(),'manual')
  returning id into attempt_b;

  insert into public.assessment_attempt_questions(
    attempt_id,owner_id,generated_question_id,question_order,question_type,
    question_payload,subject_label,possible_points
  ) values(
    attempt_a,owner_a,question_a,1,'identification',
    '{"question":"Synthetic weak question"}','Phase9 Weak Subject A',1
  ) returning id into attempt_question_a;
  insert into public.assessment_attempt_questions(
    attempt_id,owner_id,generated_question_id,question_order,question_type,
    question_payload,subject_label,possible_points
  ) values(
    attempt_b,owner_b,question_b,1,'identification',
    '{"question":"Synthetic overdue question"}','Phase9 Overdue Subject B',1
  ) returning id into attempt_question_b;

  insert into public.assessment_objective_scores(
    attempt_question_id,attempt_id,owner_id,answered,is_correct,earned_points,possible_points
  ) values(attempt_question_a,attempt_a,owner_a,true,false,0,1);
  insert into public.assessment_objective_scores(
    attempt_question_id,attempt_id,owner_id,answered,is_correct,earned_points,possible_points
  ) values(attempt_question_b,attempt_b,owner_b,true,false,0,1);

  insert into public.mastery_snapshots(
    owner_id,subject_key,subject_label,status,score,attempted_count,correct_count,
    repeated_mistake_count,explanation,calculated_at
  ) values(
    owner_a,'custom:Phase9 Weak Subject A','Phase9 Weak Subject A','low',40,10,4,2,
    'stale weak snapshot',clock_timestamp()-interval '30 days'
  );
  insert into public.mastery_snapshots(
    owner_id,subject_key,subject_label,status,score,attempted_count,correct_count,
    repeated_mistake_count,explanation,calculated_at
  ) values(
    owner_a,'custom:Phase9 Weak Subject A','Phase9 Weak Subject A','insufficient',null,2,1,0,
    'new insufficient snapshot',clock_timestamp()
  ) returning id into weak_subject_snapshot;

  insert into public.mastery_snapshots(
    owner_id,subject_key,subject_label,status,score,attempted_count,correct_count,
    repeated_mistake_count,explanation,calculated_at
  ) values(
    owner_b,'custom:Phase9 Overdue Subject B','Phase9 Overdue Subject B','low',35,8,3,2,
    'overdue subject evidence',clock_timestamp()
  );

  insert into public.spaced_repetition_items(
    owner_id,source_attempt_question_id,subject_key,subject_label,interval_index,due_at
  ) values(
    owner_a,attempt_question_a,'custom:Phase9 Weak Subject A','Phase9 Weak Subject A',2,
    clock_timestamp()-interval '1 day'
  ) returning id into repetition_a;
  insert into public.spaced_repetition_items(
    owner_id,source_attempt_question_id,subject_key,subject_label,interval_index,due_at
  ) values(
    owner_b,attempt_question_b,'custom:Phase9 Overdue Subject B','Phase9 Overdue Subject B',2,
    clock_timestamp()-interval '1 day'
  ) returning id into repetition_b;

  insert into public.study_plans(
    owner_id,target_exam_date,daily_minutes,preferred_weekdays,
    priority_subject_ids,review_length_minutes,timezone
  ) values(
    owner_a,current_date+30,30,array[1,3,5]::smallint[],
    array[subject_a]::uuid[],20,'Asia/Manila'
  ) returning id into plan_a;
  insert into public.study_plans(
    owner_id,target_exam_date,daily_minutes,preferred_weekdays,
    priority_subject_ids,review_length_minutes,timezone
  ) values(
    owner_b,current_date+30,30,array[1,3,5]::smallint[],
    array[subject_b]::uuid[],20,'Asia/Manila'
  ) returning id into plan_b;

  set local role service_role;
  perform set_config('request.jwt.claim.role','service_role',true);

  -- 1: RPC definitions
  if to_regprocedure('public.authorize_phase9_repetition(uuid,uuid)') is null
    or to_regprocedure('public.complete_phase9_repetition(uuid,uuid,text,text)') is null
    or to_regprocedure('public.reschedule_phase9_study_day(uuid,date,date)') is null
    or to_regprocedure('public.refresh_phase9_smart_review(uuid)') is null
    or not exists (
      select 1
      from pg_constraint
      where conrelid = 'public.spaced_repetition_items'::regclass
        and conname = 'spaced_repetition_items_id_owner_id_key'
        and contype = 'u'
    )
    or has_function_privilege(
      'authenticated',
      'public.complete_phase9_repetition(uuid,uuid,text,text)',
      'EXECUTE'
    )
    or not has_function_privilege(
      'service_role',
      'public.complete_phase9_repetition(uuid,uuid,text,text)',
      'EXECUTE'
    )
    or has_function_privilege(
      'authenticated',
      'public.authorize_phase9_repetition(uuid,uuid)',
      'EXECUTE'
    )
    or not has_function_privilege(
      'service_role',
      'public.authorize_phase9_repetition(uuid,uuid)',
      'EXECUTE'
    ) then
    raise exception '18/18 check 1 failed: repetition schema, RPC, or privilege contract';
  end if;

  -- 2: NULL outcome
  result := public.complete_phase9_repetition(owner_a,repetition_a,null,null);
  if result->>'error' is distinct from 'invalid_repetition_outcome' then
    raise exception '18/18 check 2 failed: NULL repetition outcome';
  end if;

  -- 3: invalid outcome
  result := public.complete_phase9_repetition(owner_a,repetition_a,'wrong',null);
  if result->>'error' is distinct from 'invalid_repetition_outcome' then
    raise exception '18/18 check 3 failed: invalid repetition outcome';
  end if;

  -- 4: completion requires a server-authorized review cycle
  result := public.complete_phase9_repetition(owner_a,repetition_a,'good','client-chosen-cycle-key');
  if result->>'error' is distinct from 'review_cycle_not_authorized' then
    raise exception '18/18 check 4 failed: caller-chosen cycle key was accepted';
  end if;
  result := public.authorize_phase9_repetition(owner_a,repetition_a);
  if result->>'ok' is distinct from 'true'
    or nullif(result->>'requestKey','') is null then
    raise exception '18/18 check 4 failed: server did not authorize due review cycle';
  end if;
  cycle_key_a := result->>'requestKey';
  second_result := public.authorize_phase9_repetition(owner_a,repetition_a);
  if second_result->>'requestKey' is distinct from cycle_key_a then
    raise exception '18/18 check 4 failed: authorization retry changed the active cycle';
  end if;
  first_result := public.complete_phase9_repetition(owner_a,repetition_a,'good',cycle_key_a);
  if first_result->>'ok' is distinct from 'true'
    or first_result->>'intervalIndex' is distinct from '3' then
    raise exception '18/18 check 4 failed: authorized repetition completion';
  end if;

  -- 5: same request key is idempotent
  second_result := public.complete_phase9_repetition(owner_a,repetition_a,'good',cycle_key_a);
  if second_result->>'alreadyApplied' is distinct from 'true'
    or second_result->>'intervalIndex' is distinct from '3' then
    raise exception '18/18 check 5 failed: durable repetition retry';
  end if;

  -- 6: conflicting outcome for same cycle
  result := public.complete_phase9_repetition(owner_a,repetition_a,'hard',cycle_key_a);
  if result->>'error' is distinct from 'conflicting_repetition_outcome' then
    raise exception '18/18 check 6 failed: conflicting repetition outcome';
  end if;

  -- 7: successful review remains future eligible
  if exists (
    select 1
    from public.spaced_repetition_items
    where id=repetition_a and owner_id=owner_a
      and (completed_at is not null or due_at <= clock_timestamp())
  ) then
    raise exception '18/18 check 7 failed: successful review removed or overdue';
  end if;
  result := public.authorize_phase9_repetition(owner_a,repetition_a);
  if result->>'error' is distinct from 'repetition_not_due' then
    raise exception '18/18 check 7 failed: a future cycle was authorized early';
  end if;
  update public.spaced_repetition_items
  set due_at=clock_timestamp()-interval '1 second'
  where id=repetition_a and owner_id=owner_a;
  result := public.authorize_phase9_repetition(owner_a,repetition_a);
  if result->>'ok' is distinct from 'true'
    or result->>'requestKey' is null
    or result->>'requestKey' = cycle_key_a then
    raise exception '18/18 check 7 failed: later review did not receive a new authorized cycle';
  end if;
  cycle_key_a_next := result->>'requestKey';
  first_result := public.complete_phase9_repetition(owner_a,repetition_a,'good',cycle_key_a_next);
  if first_result->>'ok' is distinct from 'true'
    or first_result->>'intervalIndex' is distinct from '4' then
    raise exception '18/18 check 7 failed: later review cycle did not advance once';
  end if;
  second_result := public.complete_phase9_repetition(owner_a,repetition_a,'good',cycle_key_a_next);
  if second_result->>'alreadyApplied' is distinct from 'true'
    or second_result->>'intervalIndex' is distinct from '4' then
    raise exception '18/18 check 7 failed: later review retry advanced interval again';
  end if;
  result := public.complete_phase9_repetition(owner_a,repetition_a,'good',cycle_key_a);
  if result->>'alreadyApplied' is distinct from 'true'
    or result->>'intervalIndex' is distinct from '3' then
    raise exception '18/18 check 7 failed: delayed retry lost its original cycle result';
  end if;

  -- 8: cross-owner repetition
  result := public.complete_phase9_repetition(owner_b,repetition_a,'good',cycle_key_a_next);
  if result->>'error' is distinct from 'repetition_not_owned' then
    raise exception '18/18 check 8 failed: cross-owner repetition';
  end if;

  -- 9: source/destination study days and collision
  insert into public.study_plan_days(owner_id,plan_id,plan_date,planned_minutes,focus,subject_ids,status)
  values(owner_a,plan_a,current_date+1,30,'Source rollback day',array[subject_a]::uuid[],'planned')
  returning id into source_day;
  insert into public.study_plan_days(owner_id,plan_id,plan_date,planned_minutes,focus,subject_ids,status)
  values(owner_a,plan_a,current_date+2,30,'Collision rollback day',array[subject_a]::uuid[],'planned')
  returning id into collision_day;
  result := public.reschedule_phase9_study_day(owner_a,current_date+1,current_date+2);
  if result->>'error' is distinct from 'study_day_collision' then
    raise exception '18/18 check 9 failed: study-day collision';
  end if;

  -- 10: failed rescheduling preserves source and destination
  if not exists (
    select 1 from public.study_plan_days
    where id=source_day and plan_date=current_date+1
  ) or not exists (
    select 1 from public.study_plan_days
    where id=collision_day and plan_date=current_date+2
  ) then
    raise exception '18/18 check 10 failed: collision altered existing schedules';
  end if;

  -- 11: cross-owner rescheduling
  result := public.reschedule_phase9_study_day(owner_b,current_date+1,current_date+3);
  if result->>'error' is distinct from 'study_plan_day_not_owned' then
    raise exception '18/18 check 11 failed: cross-owner study-day reschedule';
  end if;

  -- 12: latest insufficient snapshot supersedes stale weak evidence
  update public.spaced_repetition_items
  set due_at=clock_timestamp()+interval '5 days'
  where id=repetition_a;
  result := public.refresh_phase9_smart_review(owner_a);
  if result->>'ok' is distinct from 'true' then
    raise exception '18/18 check 12 failed: weak-subject refresh';
  end if;
  if exists (
    select 1
    from public.smart_review_recommendations
    where owner_id=owner_a
      and subject_key='custom:Phase9 Weak Subject A'
      and status='pending'
      and reason like '%latest sustained low%'
  ) then
    raise exception '18/18 check 12 failed: stale weak recommendation retained';
  end if;

  -- 13: latest weak snapshot creates weak recommendation
  delete from public.mastery_snapshots
  where id=weak_subject_snapshot;
  insert into public.mastery_snapshots(
    owner_id,subject_key,subject_label,status,score,attempted_count,correct_count,
    repeated_mistake_count,explanation,calculated_at
  ) values(
    owner_a,'custom:Phase9 Weak Subject A','Phase9 Weak Subject A','low',45,10,4,2,
    'latest weak snapshot',clock_timestamp()
  );
  result := public.refresh_phase9_smart_review(owner_a);
  if not exists (
    select 1
    from public.smart_review_recommendations
    where owner_id=owner_a
      and subject_key='custom:Phase9 Weak Subject A'
      and status='pending'
      and reason like '%latest sustained low%'
  ) then
    raise exception '18/18 check 13 failed: latest weak recommendation missing';
  end if;

  -- 14: overdue repetition creates overdue recommendation
  update public.spaced_repetition_items
  set due_at=clock_timestamp()-interval '1 day'
  where id=repetition_b;
  result := public.refresh_phase9_smart_review(owner_b);
  if not exists (
    select 1
    from public.smart_review_recommendations
    where owner_id=owner_b
      and subject_key='custom:Phase9 Overdue Subject B'
      and status='pending'
      and reason like '%genuinely overdue%'
  ) then
    raise exception '18/18 check 14 failed: overdue repetition recommendation missing';
  end if;

  -- 15: future repetition does not create overdue recommendation
  update public.spaced_repetition_items
  set due_at=clock_timestamp()+interval '5 days'
  where id=repetition_b;
  result := public.refresh_phase9_smart_review(owner_b);
  if exists (
    select 1
    from public.smart_review_recommendations
    where owner_id=owner_b
      and subject_key='custom:Phase9 Overdue Subject B'
      and status='pending'
      and reason like '%genuinely overdue%'
  ) then
    raise exception '18/18 check 15 failed: future repetition mislabeled overdue';
  end if;

  -- 16: repeated refresh is deduplicated
  perform public.refresh_phase9_smart_review(owner_a);
  perform public.refresh_phase9_smart_review(owner_a);
  select count(*) into duplicate_count
  from public.smart_review_recommendations
  where owner_id=owner_a
    and subject_key='custom:Phase9 Weak Subject A'
    and status='pending';
  if duplicate_count <> 1 then
    raise exception '18/18 check 16 failed: duplicate Smart Review recommendations';
  end if;

  -- 17: recommendation count matches refreshed additions
  result := public.refresh_phase9_smart_review(owner_a);
  select count(distinct recommendation.id)::integer
  into expected_pending_count
  from public.smart_review_recommendations as recommendation
  where recommendation.owner_id=owner_a
    and recommendation.status='pending'
    and (
      recommendation.expires_at is null
      or recommendation.expires_at > clock_timestamp()
    );
  if coalesce((result->>'recommendationCount')::integer, -1) <> expected_pending_count
    or coalesce((result->>'pendingRecommendationCount')::integer, -1) <> expected_pending_count then
    raise exception '18/18 check 17 failed: pending recommendation count is inaccurate';
  end if;

  -- 18: cross-user isolation
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  if exists (
    select 1
    from public.smart_review_recommendations
    where owner_id=owner_a
  ) then
    raise exception '18/18 check 18 failed: cross-user Smart Review read';
  end if;
  reset role;
end;
$$;

rollback;
