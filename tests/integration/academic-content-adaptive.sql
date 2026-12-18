-- Disposable Supabase database only. The status change is rolled back.
BEGIN;

SELECT set_config('academic_test.lesson', id::text, true)
FROM public.learning_lessons
WHERE status = 'published' AND verification_status = 'verified'
LIMIT 1;

DO $fixture$
DECLARE v_owner uuid := gen_random_uuid(); v_deck uuid; v_card uuid;
BEGIN
  PERFORM set_config('academic_test.owner', v_owner::text, true);
  INSERT INTO auth.users(id, email, raw_user_meta_data)
    VALUES (v_owner, 'adaptive-' || v_owner::text || '@example.invalid',
      '{"full_name":"Disposable Adaptive Learner"}'::jsonb);
  INSERT INTO public.flashcard_decks(owner_id, title, source_type)
    VALUES (v_owner, 'Disposable source eligibility', 'lesson') RETURNING id INTO v_deck;
  INSERT INTO public.flashcards
    (owner_id, deck_id, front, back, source_type, source_lesson_id, source_lesson_revision_id)
    SELECT v_owner, v_deck, 'Concept?', 'Concept.', 'lesson', l.id, r.id
    FROM public.learning_lessons l
    JOIN public.lesson_revisions r ON r.lesson_id = l.id AND r.version = l.source_version
    WHERE l.id = current_setting('academic_test.lesson')::uuid
    RETURNING id INTO v_card;
  PERFORM set_config('academic_test.card', v_card::text, true);
END
$fixture$;

SET LOCAL ROLE service_role;
DO $before$
DECLARE v_bundle jsonb;
BEGIN
  v_bundle := public.read_adaptive_bundle(current_setting('academic_test.owner')::uuid);
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_bundle->'lessons') item
    WHERE item->>'id' = current_setting('academic_test.lesson')
  ) THEN RAISE EXCEPTION 'Published lesson absent from adaptive source set'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_bundle->'flashcards') item
    WHERE item->>'id' = current_setting('academic_test.card')
  ) THEN RAISE EXCEPTION 'Published lesson flashcard absent from adaptive source set'; END IF;
END
$before$;
RESET ROLE;

UPDATE public.learning_lessons SET status = 'draft'
WHERE id = current_setting('academic_test.lesson')::uuid;

SET LOCAL ROLE service_role;
DO $after$
DECLARE v_bundle jsonb;
BEGIN
  v_bundle := public.read_adaptive_bundle(current_setting('academic_test.owner')::uuid);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_bundle->'lessons') item
    WHERE item->>'id' = current_setting('academic_test.lesson')
  ) THEN RAISE EXCEPTION 'Inactive lesson entered adaptive source set'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_bundle->'flashcards') item
    WHERE item->>'id' = current_setting('academic_test.card')
  ) THEN RAISE EXCEPTION 'Inactive lesson flashcard entered adaptive source set'; END IF;
END
$after$;
RESET ROLE;
ROLLBACK;
