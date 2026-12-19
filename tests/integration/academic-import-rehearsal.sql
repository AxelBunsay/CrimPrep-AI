-- Disposable database only. Synthetic draft import and learner visibility checks.
-- The entire fixture is rolled back; this is not academic approval.
BEGIN;

DO $fixture$
DECLARE
  v_area uuid;
  v_subject uuid;
  v_competency uuid;
  v_bloom uuid;
  v_module uuid;
  v_lesson uuid;
  v_revision uuid;
  v_reference uuid;
  v_question uuid;
  v_author uuid := gen_random_uuid();
  v_reviewer uuid := gen_random_uuid();
  v_learner uuid := gen_random_uuid();
  v_check jsonb := jsonb_build_array(jsonb_build_object(
    'type', 'multiple_choice',
    'prompt', 'Which synthetic classroom response respects a stated learning objective?',
    'options', jsonb_build_array('Explain the objective', 'Replace it silently', 'Ignore the source', 'Assume approval'),
    'answer', 'Explain the objective',
    'explanation', 'This is a synthetic draft rationale, not a verified academic answer.'));
  v_duplicate_blocked boolean := false;
BEGIN
  SELECT a.id, a.blueprint_subject_id, c.id INTO v_area, v_subject, v_competency
  FROM public.learning_coverage_areas a
  JOIN public.exam_competencies c ON c.blueprint_subject_id = a.blueprint_subject_id
  ORDER BY a.id, c.id LIMIT 1;
  SELECT id INTO v_bloom FROM public.bloom_cognitive_levels ORDER BY id LIMIT 1;
  IF v_area IS NULL OR v_competency IS NULL OR v_bloom IS NULL THEN
    RAISE EXCEPTION 'Synthetic mapping prerequisites absent';
  END IF;

  INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
    (v_author, 'import-author-' || v_author || '@example.invalid', '{}'::jsonb),
    (v_reviewer, 'import-reviewer-' || v_reviewer || '@example.invalid', '{}'::jsonb),
    (v_learner, 'import-learner-' || v_learner || '@example.invalid', '{}'::jsonb);
  INSERT INTO public.question_quality_reviewers(user_id, scope) VALUES (v_reviewer, 'synthetic');
  INSERT INTO public.learning_modules(coverage_area_id, slug, title, summary, sort_order)
  VALUES (v_area, 'synthetic-import-' || v_author, 'Synthetic review module', 'Unapproved test fixture', 100)
  RETURNING id INTO v_module;
  INSERT INTO public.learning_lessons(module_id, slug, title, introduction, learning_objectives,
    sections, key_terms, review_points, summary, knowledge_checks)
  VALUES (v_module, 'synthetic-lesson', 'Synthetic draft lesson', 'Synthetic educational fixture.',
    '["Explain a synthetic objective"]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    'Synthetic summary.', v_check)
  RETURNING id INTO v_lesson;
  INSERT INTO public.lesson_revisions(lesson_id, version, content_snapshot)
  VALUES (v_lesson, 1, jsonb_build_object('title', 'Synthetic draft lesson',
    'learning_objectives', '["Explain a synthetic objective"]'::jsonb,
    'knowledge_checks', v_check))
  RETURNING id INTO v_revision;
  INSERT INTO public.competency_lesson_mappings(competency_id, lesson_id, revision_id,
    mapping_status, evidence_basis)
  VALUES (v_competency, v_lesson, v_revision, 'suggested', 'Synthetic mapping for rehearsal');
  INSERT INTO public.lesson_source_mappings(lesson_id, competency_id, coverage_area_id)
  VALUES (v_lesson, v_competency, v_area);
  INSERT INTO public.academic_references(reference_code, title, source_type,
    verification_status, verification_note)
  VALUES ('SYNTHETIC-IMPORT-' || v_author, 'Synthetic source placeholder',
    'official_publication', 'unverified', 'Not an academic source; rehearsal only')
  RETURNING id INTO v_reference;
  INSERT INTO public.lesson_references(lesson_id, reference_id, citation_label)
  VALUES (v_lesson, v_reference, 'Unverified synthetic placeholder');
  INSERT INTO public.lesson_knowledge_check_mappings(lesson_id, revision_id, check_index,
    prompt, question_type, cognitive_level_id, classification_status, rationale, source)
  VALUES (v_lesson, v_revision, 1,
    'Which synthetic classroom response respects a stated learning objective?',
    'multiple_choice', v_bloom, 'suggested',
    'Synthetic draft rationale, not academic verification', 'Synthetic source placeholder');
  INSERT INTO public.question_quality_versions(origin, test_owner, author_id, lesson_id,
    revision_id, question)
  VALUES ('synthetic', v_reviewer, v_author, v_lesson, v_revision,
    jsonb_build_object('subjectId', v_subject, 'competencyId', v_competency,
      'bloomLevelId', v_bloom, 'type', 'multiple_choice',
      'prompt', 'Which synthetic classroom response respects a stated learning objective?',
      'options', v_check->0->'options', 'answer', 'Explain the objective',
      'rationale', 'Synthetic draft rationale; requires qualified review.'))
  RETURNING id INTO v_question;

  IF NOT EXISTS (SELECT 1 FROM public.learning_lessons WHERE id = v_lesson
      AND status = 'draft' AND verification_status = 'draft')
    OR NOT EXISTS (SELECT 1 FROM public.lesson_revisions WHERE id = v_revision
      AND revision_status = 'draft')
    OR NOT EXISTS (SELECT 1 FROM public.question_quality_versions
      WHERE lesson_id = v_lesson AND state = 'draft' AND author_id = v_author)
    OR NOT EXISTS (SELECT 1 FROM public.lesson_references
      WHERE lesson_id = v_lesson AND reference_id = v_reference) THEN
    RAISE EXCEPTION 'Imported synthetic draft lost status, attribution or provenance';
  END IF;
  BEGIN
    INSERT INTO public.learning_lessons(module_id, slug, title, introduction, summary)
    VALUES (v_module, 'synthetic-lesson', 'Duplicate', 'Duplicate', 'Duplicate');
  EXCEPTION WHEN unique_violation THEN v_duplicate_blocked := true;
  END;
  IF NOT v_duplicate_blocked THEN RAISE EXCEPTION 'Duplicate lesson slug was accepted'; END IF;
  PERFORM set_config('academic_import.lesson', v_lesson::text, true);
  PERFORM set_config('academic_import.learner', v_learner::text, true);
  PERFORM set_config('academic_import.question', v_question::text, true);
  PERFORM set_config('academic_import.reviewer', v_reviewer::text, true);
END
$fixture$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', current_setting('academic_import.learner'), true);
DO $visibility$
BEGIN
  IF EXISTS (SELECT 1 FROM public.learning_lessons
      WHERE id = current_setting('academic_import.lesson')::uuid)
    OR EXISTS (SELECT 1 FROM public.lesson_revisions
      WHERE lesson_id = current_setting('academic_import.lesson')::uuid)
    OR EXISTS (SELECT 1 FROM public.question_quality_versions
      WHERE lesson_id = current_setting('academic_import.lesson')::uuid) THEN
    RAISE EXCEPTION 'Unapproved synthetic draft visible to learner';
  END IF;
END
$visibility$;
RESET ROLE;

-- These decisions exist in the offline packet but have no database transition yet.
SET LOCAL ROLE service_role;
DO $unsupported$
DECLARE v_action text; v_refused boolean;
BEGIN
  FOREACH v_action IN ARRAY ARRAY['reject', 'request_revision'] LOOP
    v_refused := false;
    BEGIN
      PERFORM public.transition_question_quality(
        current_setting('academic_import.question')::uuid, 0, v_action,
        current_setting('academic_import.reviewer')::uuid);
    EXCEPTION WHEN OTHERS THEN
      v_refused := SQLERRM LIKE 'Invalid review action%';
    END;
    IF NOT v_refused THEN RAISE EXCEPTION 'Unexpected review action result: %', v_action; END IF;
  END LOOP;
END
$unsupported$;
RESET ROLE;

ROLLBACK;
