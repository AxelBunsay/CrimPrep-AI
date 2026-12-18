-- Disposable Supabase database only. Synthetic fixtures are rolled back.
BEGIN;

DO $setup$
DECLARE
  v_author uuid := gen_random_uuid();
  v_reviewer uuid := gen_random_uuid();
  v_question uuid;
  v_lesson uuid;
  v_revision uuid;
  v_subject uuid;
  v_competency uuid;
  v_bloom uuid;
BEGIN
  SELECT l.id, r.id, c.blueprint_subject_id, m.competency_id
  INTO v_lesson, v_revision, v_subject, v_competency
  FROM public.learning_lessons l
  JOIN public.learning_modules lm ON lm.id = l.module_id
  JOIN public.learning_coverage_areas c ON c.id = lm.coverage_area_id
  JOIN public.lesson_revisions r ON r.lesson_id = l.id AND r.version = l.source_version
  JOIN public.competency_lesson_mappings m ON m.lesson_id = l.id AND m.revision_id = r.id
  WHERE l.status = 'published' AND l.verification_status = 'verified'
    AND lm.status = 'published' AND r.revision_status = 'published'
  LIMIT 1;
  SELECT id INTO v_bloom FROM public.bloom_cognitive_levels LIMIT 1;
  IF v_lesson IS NULL OR v_bloom IS NULL THEN
    RAISE EXCEPTION 'Current mapped lesson fixture unavailable';
  END IF;
  INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
    (v_author, 'academic-author-' || v_author::text || '@example.invalid', '{"full_name":"Disposable Author"}'::jsonb),
    (v_reviewer, 'academic-reviewer-' || v_reviewer::text || '@example.invalid', '{"full_name":"Disposable Reviewer"}'::jsonb);
  INSERT INTO public.question_quality_reviewers(user_id, scope) VALUES
    (v_author, 'academic'), (v_reviewer, 'academic');
  INSERT INTO public.question_quality_versions
    (origin, author_id, lesson_id, revision_id, question)
  VALUES
    ('original', v_author, v_lesson, v_revision,
     jsonb_build_object('subjectId',v_subject,'competencyId',v_competency,
       'bloomLevelId',v_bloom,'type','multiple_choice',
       'prompt','Which public-service response best respects the documented rights?',
       'options',jsonb_build_array('Explain the safeguard','Skip the safeguard','Ignore the record','Assume a result'),
       'answer','Explain the safeguard'))
  RETURNING id INTO v_question;
  PERFORM set_config('academic_test.question', v_question::text, true);
  PERFORM set_config('academic_test.author', v_author::text, true);
  PERFORM set_config('academic_test.reviewer', v_reviewer::text, true);
  INSERT INTO public.question_quality_versions
    (origin, lesson_id, revision_id, question)
  SELECT 'legacy', v_lesson, v_revision, question
  FROM public.question_quality_versions WHERE id = v_question
  RETURNING id INTO v_question;
  PERFORM set_config('academic_test.legacy_question', v_question::text, true);
END
$setup$;

SET LOCAL ROLE service_role;
SELECT public.transition_question_quality(
  current_setting('academic_test.question')::uuid, 0, 'validate', NULL,
  '{"validatorVersion":"structural-v1","structuralPass":true,"academicVerified":false}'::jsonb);
SELECT public.transition_question_quality(
  current_setting('academic_test.legacy_question')::uuid, 0, 'validate', NULL,
  '{"validatorVersion":"structural-v1","structuralPass":true,"academicVerified":false}'::jsonb);

DO $review$
DECLARE
  v_blocked boolean := false;
  v_checklist jsonb := '{"factualAccuracy":true,"answerDefensibility":true,"sourceCurrency":true,"subjectAlignment":true,"competencyAlignment":true,"cognitiveClassification":true,"difficultyBasis":true,"duplicatePurpose":true,"originality":true,"academicSafety":true}'::jsonb;
  v_result jsonb;
BEGIN
  BEGIN
    PERFORM public.transition_question_quality(
      current_setting('academic_test.question')::uuid, 2, 'approve',
      current_setting('academic_test.author')::uuid, NULL,
      'Synthetic self-review must be refused by the database.', v_checklist);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Author attribution and independent review are required%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Self approval was accepted'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.transition_question_quality(
      current_setting('academic_test.legacy_question')::uuid, 2, 'approve',
      current_setting('academic_test.reviewer')::uuid, NULL,
      'Unknown historical authorship must remain unapproved.', v_checklist);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Author attribution and independent review are required%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Unknown legacy author was approved'; END IF;

  SELECT public.transition_question_quality(
    current_setting('academic_test.question')::uuid, 2, 'approve',
    current_setting('academic_test.reviewer')::uuid, NULL,
    'Independent synthetic review confirms the isolated fixture.', v_checklist)
  INTO v_result;
  IF v_result->>'state' IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Independent approval failed';
  END IF;
  SELECT public.transition_question_quality(
    current_setting('academic_test.question')::uuid, 3, 'publish',
    current_setting('academic_test.reviewer')::uuid, NULL,
    'Independent synthetic publication stays inside rollback.')
  INTO v_result;
  IF v_result->>'state' IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'Independent publication failed';
  END IF;
END
$review$;

RESET ROLE;
ROLLBACK;
