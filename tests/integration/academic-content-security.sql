-- Run only against a fresh disposable Supabase database after all migrations.
-- Every fixture and attempted mutation is rolled back.
BEGIN;

DO $test$
DECLARE
  v_lesson uuid;
  v_revision uuid;
  v_blocked boolean;
  v_owner uuid := gen_random_uuid();
  v_result jsonb;
  v_expected text;
  v_actual text;
  v_attempt jsonb;
  v_history jsonb;
  v_history_after jsonb;
  v_session uuid;
BEGIN
  SELECT l.id, r.id INTO v_lesson, v_revision
  FROM public.learning_lessons l
  JOIN public.lesson_revisions r ON r.lesson_id = l.id AND r.version = l.source_version
  WHERE l.status = 'published' AND r.revision_status = 'published'
  LIMIT 1;
  IF v_lesson IS NULL THEN RAISE EXCEPTION 'Fixture requires a published lesson revision'; END IF;

  v_blocked := false;
  BEGIN
    UPDATE public.lesson_revisions SET revision_note = 'unauthorized edit' WHERE id = v_revision;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Published lesson revisions are immutable%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Published revision update was accepted'; END IF;

  v_blocked := false;
  BEGIN
    DELETE FROM public.lesson_revisions WHERE id = v_revision;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Published lesson revisions are immutable%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Published revision delete was accepted'; END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.review_session_lesson_sources
      (owner_id, review_session_id, lesson_id, revision_id, source_snapshot)
    VALUES
      (gen_random_uuid(), gen_random_uuid(), v_lesson, v_revision,
       jsonb_build_object('lesson_id', v_lesson, 'revision_id', v_revision));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Review source owner must match its review session%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Forged review source owner/session was accepted'; END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.question_quality_versions
      (origin, lesson_id, revision_id, question)
    VALUES ('original', v_lesson, v_revision, '{}'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Question author identity is required%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'New original without author was accepted'; END IF;

  -- A newly created synthetic owner exercises the trusted practice RPC.
  INSERT INTO auth.users(id, email, raw_user_meta_data)
    VALUES (v_owner, 'academic-test-' || v_owner::text || '@example.invalid',
            '{"full_name":"Disposable Academic Test"}'::jsonb);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  SELECT content_snapshot->'knowledge_checks'->0->>'prompt'
    INTO v_expected FROM public.lesson_revisions WHERE id = v_revision;
  UPDATE public.learning_lessons SET knowledge_checks = '[]'::jsonb WHERE id = v_lesson;
  SELECT public.create_lesson_practice(v_lesson) INTO v_result;
  IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Published revision practice failed: %', v_result->>'error';
  END IF;
  v_session := (v_result->>'sessionId')::uuid;
  SELECT q.question_payload->>'question' INTO v_actual
  FROM public.generated_questions q
  WHERE q.review_session_id = v_session
  ORDER BY q.created_at LIMIT 1;
  IF v_actual IS DISTINCT FROM v_expected THEN
    RAISE EXCEPTION 'Practice used mutable lesson content rather than revision snapshot';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.review_session_lesson_sources
    WHERE review_session_id = v_session
      AND owner_id = v_owner AND revision_id = v_revision
  ) THEN RAISE EXCEPTION 'Practice provenance was not recorded'; END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  SELECT public.start_assessment_attempt(v_owner, v_session, 'learning')
    INTO v_attempt;
  IF v_attempt->>'ok' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Historical attempt fixture could not start: %', v_attempt->>'error';
  END IF;
  SELECT public.submit_assessment_attempt(v_owner, (v_attempt->>'attemptId')::uuid)
    INTO v_result;
  IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Historical attempt fixture could not submit: %', v_result->>'error';
  END IF;
  SELECT jsonb_build_object('attempt', to_jsonb(a),
    'questions', (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id)
      FROM public.assessment_attempt_questions q WHERE q.attempt_id = a.id),
    'summary', (SELECT to_jsonb(s) FROM public.assessment_summaries s WHERE s.attempt_id = a.id))
  INTO v_history FROM public.assessment_attempts a
  WHERE a.id = (v_attempt->>'attemptId')::uuid;
  IF v_history IS NULL THEN RAISE EXCEPTION 'Submitted history snapshot missing'; END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.review_session_lesson_sources
      (owner_id, review_session_id, lesson_id, revision_id, source_snapshot)
    VALUES (v_owner, v_session, v_lesson, v_revision,
      jsonb_build_object('lesson_id', gen_random_uuid(), 'revision_id', v_revision));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Review source snapshot does not match%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Mismatched lesson provenance was accepted'; END IF;

  UPDATE public.learning_lessons SET status = 'draft' WHERE id = v_lesson;
  v_blocked := false;
  BEGIN
    INSERT INTO public.review_session_lesson_sources
      (owner_id, review_session_id, lesson_id, revision_id, source_snapshot)
    VALUES (v_owner, v_session, v_lesson, v_revision,
      jsonb_build_object('lesson_id', v_lesson, 'revision_id', v_revision));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := SQLERRM LIKE 'Current published lesson revision is required%';
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Inactive lesson provenance was accepted'; END IF;
  SELECT jsonb_build_object('attempt', to_jsonb(a),
    'questions', (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id)
      FROM public.assessment_attempt_questions q WHERE q.attempt_id = a.id),
    'summary', (SELECT to_jsonb(s) FROM public.assessment_summaries s WHERE s.attempt_id = a.id))
  INTO v_history_after FROM public.assessment_attempts a
  WHERE a.id = (v_attempt->>'attemptId')::uuid;
  IF v_history_after IS DISTINCT FROM v_history THEN
    RAISE EXCEPTION 'Historical attempt, question snapshots, or score changed after source deactivation';
  END IF;

  IF has_function_privilege('anon', 'public.create_lesson_practice(uuid)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.create_lesson_practice(uuid)', 'EXECUTE')
  THEN RAISE EXCEPTION 'Lesson practice RPC grants are incorrect'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  ) THEN RAISE EXCEPTION 'Public table without RLS'; END IF;
  IF (SELECT count(*) FROM pg_policies) <> 100 THEN
    RAISE EXCEPTION 'Unexpected RLS policy count';
  END IF;
END
$test$;

ROLLBACK;
