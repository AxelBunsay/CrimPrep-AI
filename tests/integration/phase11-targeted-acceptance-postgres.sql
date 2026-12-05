-- Rollback-only Phase 11 defect regression and controlled expiration check.
-- Run only against the disposable local PostgreSQL container with AI_ENABLED=false.
begin;

do $phase11_targeted_acceptance$
declare
  test_owner_id uuid := gen_random_uuid();
  review_session_id uuid;
  job_id uuid;
  generated_question_id uuid;
  start_result jsonb;
  submit_result jsonb;
  refresh_result jsonb;
  late_save_result jsonb;
  test_attempt_id uuid;
  test_attempt_question_id uuid;
  attempt_status text;
  attempt_reason text;
  saved_responses integer;
  weak_recommendations integer;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    is_sso_user, is_anonymous
  ) values (
    test_owner_id, 'authenticated', 'authenticated',
    'phase11-targeted-' || test_owner_id::text || '@example.test', '',
    clock_timestamp(), clock_timestamp(), clock_timestamp(), '{}'::jsonb, '{}'::jsonb,
    false, false
  );

  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  -- Insufficient evidence must not produce a weak-subject recommendation.
  insert into public.mastery_snapshots (
    owner_id, subject_key, subject_label, status, score, attempted_count,
    correct_count, repeated_mistake_count, explanation, calculated_at
  ) values (
    test_owner_id, 'custom:Phase11 First Qualifying Subject', 'Phase11 First Qualifying Subject',
    'insufficient', null, 4, 1, 0, 'four-attempt regression fixture', clock_timestamp()
  );

  refresh_result := public.refresh_phase9_smart_review(test_owner_id);
  if refresh_result->>'ok' is distinct from 'true' then
    raise exception 'Smart Review refresh failed for the four-attempt fixture';
  end if;
  select count(*) into weak_recommendations
  from public.smart_review_recommendations
  where owner_id = test_owner_id
    and subject_key = 'custom:Phase11 First Qualifying Subject'
    and status = 'pending'
    and reason like '%latest sustained low or developing%';
  if weak_recommendations <> 0 then
    raise exception 'Fewer than five attempts incorrectly created a weak-subject recommendation';
  end if;

  -- Persist the first qualifying finalized-assessment snapshot, then refresh.
  insert into public.mastery_snapshots (
    owner_id, subject_key, subject_label, status, score, attempted_count,
    correct_count, repeated_mistake_count, explanation, calculated_at
  ) values (
    test_owner_id, 'custom:Phase11 First Qualifying Subject', 'Phase11 First Qualifying Subject',
    'low', 20, 5, 1, 0, 'first qualifying finalized-assessment snapshot', clock_timestamp()
  );
  refresh_result := public.refresh_phase9_smart_review(test_owner_id);
  if refresh_result->>'ok' is distinct from 'true' or not exists (
    select 1
    from public.smart_review_recommendations
    where owner_id = test_owner_id
      and subject_key = 'custom:Phase11 First Qualifying Subject'
      and status = 'pending'
      and reason like '%latest sustained low or developing%'
  ) then
    raise exception 'First qualifying mastery snapshot did not produce a Smart Review recommendation';
  end if;

  perform public.refresh_phase9_smart_review(test_owner_id);
  perform public.refresh_phase9_smart_review(test_owner_id);
  select count(*) into weak_recommendations
  from public.smart_review_recommendations
  where owner_id = test_owner_id
    and subject_key = 'custom:Phase11 First Qualifying Subject'
    and status = 'pending'
    and reason like '%latest sustained low or developing%';
  if weak_recommendations <> 1 then
    raise exception 'Repeated materialization created duplicate Smart Review recommendations';
  end if;

  -- A 60-second exam respects the production minimum; force-expiration is rejected early.
  insert into public.review_sessions (
    owner_id, title, format, objective_count, essay_count, difficulty, language, coverage_summary
  ) values (
    test_owner_id, 'Phase 11 local expiration fixture', 'quiz', 1, 0, 'intermediate', 'english',
    'Synthetic rollback-only expiration check'
  ) returning id into review_session_id;

  insert into public.ai_generation_jobs (
    owner_id, review_session_id, status, format, objective_count, essay_count,
    difficulty, language, source_fingerprint, configuration_fingerprint
  ) values (
    test_owner_id, review_session_id, 'ready', 'quiz', 1, 0, 'intermediate', 'english',
    'phase11-local-expiration', 'phase11-local-expiration'
  ) returning id into job_id;

  insert into public.generated_questions (
    owner_id, job_id, review_session_id, question_type, question_payload, difficulty
  ) values (
    test_owner_id, job_id, review_session_id, 'multiple_choice',
    '{"question":"Which is a synthetic test choice?"}'::jsonb, 'easy'
  ) returning id into generated_question_id;

  insert into public.generated_question_answers (owner_id, question_id, answer_payload)
  values (
    test_owner_id, generated_question_id,
    '{"correctAnswer":"Synthetic option","explanation":"Local deterministic fixture."}'::jsonb
  );

  start_result := public.start_assessment_attempt(test_owner_id, review_session_id, 'exam', 59);
  if start_result->>'error' is distinct from 'invalid_duration' then
    raise exception 'Exam duration below the production minimum was not rejected';
  end if;

  start_result := public.start_assessment_attempt(test_owner_id, review_session_id, 'exam', 60);
  if start_result->>'ok' is distinct from 'true' then
    raise exception 'Could not start the 60-second local exam fixture: %', start_result;
  end if;
  test_attempt_id := (start_result->>'attemptId')::uuid;
  select question.id into test_attempt_question_id
  from public.assessment_attempt_questions question
  where question.attempt_id = test_attempt_id and question.owner_id = test_owner_id
  order by question.question_order
  limit 1;
  if test_attempt_question_id is null then
    raise exception 'Expired exam fixture has no attempt question';
  end if;

  submit_result := public.submit_assessment_attempt(test_owner_id, test_attempt_id, true);
  if submit_result->>'error' is distinct from 'deadline_not_reached' then
    raise exception 'Early forced expiration was not rejected: %', submit_result;
  end if;

  perform pg_sleep(61);
  late_save_result := public.save_assessment_response(
    test_owner_id, test_attempt_id, test_attempt_question_id, '"Synthetic option"'::jsonb, false
  );
  if late_save_result->>'ok' is distinct from 'false'
    or late_save_result->>'error' is distinct from 'deadline_expired' then
    raise exception 'Post-deadline response was not rejected and finalized: %', late_save_result;
  end if;

  select count(*) into saved_responses
  from public.assessment_responses response
  where response.attempt_id = test_attempt_id and response.owner_id = test_owner_id;
  if saved_responses <> 0 then
    raise exception 'A response was persisted after the server-side deadline';
  end if;

  submit_result := public.submit_assessment_attempt(test_owner_id, test_attempt_id, true);
  if submit_result->>'ok' is distinct from 'true'
    or submit_result->>'alreadySubmitted' is distinct from 'true'
    or submit_result->>'status' is distinct from 'expired' then
    raise exception 'Repeated expiration finalization was not idempotent: %', submit_result;
  end if;

  select status, submission_reason
  into attempt_status, attempt_reason
  from public.assessment_attempts
  where id = test_attempt_id and owner_id = test_owner_id;
  if attempt_status is distinct from 'expired' or attempt_reason is distinct from 'time_expired' then
    raise exception 'Expired exam state or reason was not persisted correctly';
  end if;
end;
$phase11_targeted_acceptance$;

rollback;
