-- Disposable Supabase only. Synthetic workflow data is rolled back.
BEGIN;
DO $fixture$
DECLARE
  v_author uuid:=gen_random_uuid(); v_reviewer uuid:=gen_random_uuid(); v_publisher uuid:=gen_random_uuid(); v_learner uuid:=gen_random_uuid();
  v_area uuid; v_competency uuid; v_reference uuid; v_module uuid; v_lesson uuid; v_review uuid; v_result jsonb; v_snapshot jsonb;
BEGIN
  SELECT id INTO v_area FROM public.learning_coverage_areas ORDER BY id LIMIT 1;
  SELECT id INTO v_competency FROM public.exam_competencies WHERE blueprint_subject_id=(SELECT blueprint_subject_id FROM public.learning_coverage_areas WHERE id=v_area) ORDER BY id LIMIT 1;
  IF v_area IS NULL OR v_competency IS NULL THEN RAISE EXCEPTION 'Curriculum fixture missing'; END IF;
  INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
    (v_author,'lesson-author-'||v_author||'@example.invalid','{}'),
    (v_reviewer,'lesson-reviewer-'||v_reviewer||'@example.invalid','{}'),
    (v_publisher,'lesson-publisher-'||v_publisher||'@example.invalid','{}'),
    (v_learner,'lesson-learner-'||v_learner||'@example.invalid','{}');
  INSERT INTO public.learning_modules(coverage_area_id,slug,title,sort_order,status)
    VALUES(v_area,'academic-review-test-'||v_author,'Synthetic review module',99,'draft') RETURNING id INTO v_module;
  INSERT INTO public.learning_lessons(module_id,slug,title,introduction,summary,status,verification_status)
    VALUES(v_module,'academic-review-lesson','Synthetic review lesson','Draft introduction','Draft summary','draft','draft') RETURNING id INTO v_lesson;
  INSERT INTO public.lesson_source_mappings(lesson_id,competency_id,coverage_area_id) VALUES(v_lesson,v_competency,v_area);
  SELECT id INTO v_reference FROM public.academic_references WHERE verification_status='verified' ORDER BY id LIMIT 1;
  IF v_reference IS NULL THEN RAISE EXCEPTION 'Verified source fixture unavailable'; END IF;
  INSERT INTO public.lesson_references(lesson_id,reference_id,citation_label) VALUES(v_lesson,v_reference,'Existing verified source; synthetic workflow fixture');
  PERFORM set_config('academic_test.author',v_author::text,true);
  PERFORM set_config('academic_test.reviewer',v_reviewer::text,true);
  PERFORM set_config('academic_test.publisher',v_publisher::text,true);
  PERFORM set_config('academic_test.learner',v_learner::text,true);
  PERFORM set_config('academic_test.lesson',v_lesson::text,true);
  PERFORM set_config('academic_test.snapshot','{"title":"Synthetic reviewed lesson","introduction":"Synthetic only","learning_objectives":["Explain a synthetic concept"],"sections":[],"key_terms":[],"review_points":[],"summary":"Synthetic summary","knowledge_checks":[{"type":"multiple_choice","prompt":"Which test response is supported by this synthetic lesson?","options":["Use the reviewed snapshot","Ignore the version","Assume a source","Skip review"],"answer":"Use the reviewed snapshot","explanation":"Test fixture only."}]}',true);
END
$fixture$;

SET LOCAL ROLE service_role;
DO $submit$
DECLARE v_review uuid; v_result jsonb; v_blocked boolean;
BEGIN
  INSERT INTO public.learning_content_reviewers(user_id,scope,synthetic_owner) VALUES
    (current_setting('academic_test.author')::uuid,'synthetic_author',current_setting('academic_test.author')::uuid),
    (current_setting('academic_test.reviewer')::uuid,'synthetic_reviewer',current_setting('academic_test.author')::uuid),
    (current_setting('academic_test.publisher')::uuid,'synthetic_publisher',current_setting('academic_test.author')::uuid);
  v_review:=public.create_lesson_draft_revision(current_setting('academic_test.lesson')::uuid,current_setting('academic_test.author')::uuid,
    current_setting('academic_test.snapshot')::jsonb,'first synthetic revision',current_setting('academic_test.author')::uuid);
  v_result:=public.transition_learning_content_review(v_review,0,'submit',current_setting('academic_test.author')::uuid,'submit test');
  IF v_result->>'state'<>'under_review' THEN RAISE EXCEPTION 'Submission failed'; END IF;
  PERFORM set_config('academic_test.review',v_review::text,true);
END
$submit$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.learner'),true);
DO $learner_block$
BEGIN
  IF EXISTS(SELECT 1 FROM public.learning_lessons WHERE id=current_setting('academic_test.lesson')::uuid)
    OR EXISTS(SELECT 1 FROM public.lesson_revisions WHERE lesson_id=current_setting('academic_test.lesson')::uuid)
    OR EXISTS(SELECT 1 FROM public.learning_content_reviews)
    OR EXISTS(SELECT 1 FROM public.learning_content_review_events) THEN
    RAISE EXCEPTION 'Learner can read an unapproved lesson or review record';
  END IF;
  IF has_function_privilege('authenticated','public.transition_learning_content_review(uuid,integer,text,uuid,text,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated role can call privileged transition function';
  END IF;
  IF coalesce((public.create_lesson_practice(current_setting('academic_test.lesson')::uuid)->>'ok')::boolean,false) THEN
    RAISE EXCEPTION 'Practice quiz accepted an unapproved lesson';
  END IF;
END
$learner_block$;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.reviewer'),true);
DO $reviewer_scope$
BEGIN
  IF EXISTS(SELECT 1 FROM public.learning_content_reviews) OR EXISTS(SELECT 1 FROM public.learning_content_review_events) THEN
    RAISE EXCEPTION 'Unassigned submission is visible to an unassigned reviewer';
  END IF;
END
$reviewer_scope$;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.publisher'),true);
DO $publisher_queue$
BEGIN
  IF (SELECT count(*) FROM public.learning_content_reviews)<>1
    OR NOT EXISTS(SELECT 1 FROM public.learning_content_reviews WHERE id=current_setting('academic_test.review')::uuid AND state='under_review' AND assigned_reviewer IS NULL)
    OR NOT EXISTS(SELECT 1 FROM public.learning_content_review_events WHERE review_id=current_setting('academic_test.review')::uuid) THEN
    RAISE EXCEPTION 'Publisher cannot access the unassigned submission queue';
  END IF;
END
$publisher_queue$;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.learner'),true);
DO $cross_account$
BEGIN
  IF EXISTS(SELECT 1 FROM public.learning_content_reviews) THEN RAISE EXCEPTION 'Cross-account review access was allowed'; END IF;
END
$cross_account$;

RESET ROLE;
SET LOCAL ROLE service_role;
DO $assignment$
DECLARE v_review uuid:=current_setting('academic_test.review')::uuid; v_result jsonb; v_blocked boolean;
BEGIN
  v_result:=public.transition_learning_content_review(v_review,1,'assign',current_setting('academic_test.publisher')::uuid,'independent assignment',current_setting('academic_test.reviewer')::uuid);
  IF v_result->>'ok'<>'true' THEN RAISE EXCEPTION 'Assignment failed'; END IF;
  v_blocked:=false;
  BEGIN UPDATE public.learning_content_reviews SET assigned_reviewer=current_setting('academic_test.author')::uuid WHERE id=v_review;
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Use the lesson review transition function%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Direct reviewer assignment bypassed the workflow'; END IF;
  v_blocked:=false;
  BEGIN INSERT INTO public.learning_content_review_events(review_id,revision_id,content_sha256,actor_id,action,to_state,state_version)
    SELECT id,revision_id,content_sha256,current_setting('academic_test.publisher')::uuid,'assigned','under_review',99
    FROM public.learning_content_reviews WHERE id=v_review;
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Lesson review events must match a workflow transition%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Direct review event insertion bypassed the workflow'; END IF;
END
$assignment$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.reviewer'),true);
DO $assigned_reviewer$
BEGIN
  IF (SELECT count(*) FROM public.learning_content_reviews)<>1
    OR NOT EXISTS(SELECT 1 FROM public.learning_content_reviews WHERE id=current_setting('academic_test.review')::uuid)
    OR NOT EXISTS(SELECT 1 FROM public.learning_content_review_events WHERE review_id=current_setting('academic_test.review')::uuid) THEN
    RAISE EXCEPTION 'Assigned reviewer cannot read their submission and history';
  END IF;
END
$assigned_reviewer$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $decisions$
DECLARE
  v_author uuid:=current_setting('academic_test.author')::uuid; v_reviewer uuid:=current_setting('academic_test.reviewer')::uuid;
  v_publisher uuid:=current_setting('academic_test.publisher')::uuid; v_lesson uuid:=current_setting('academic_test.lesson')::uuid;
  v_review uuid:=current_setting('academic_test.review')::uuid; v_result jsonb; v_blocked boolean; v_snapshot jsonb:=current_setting('academic_test.snapshot')::jsonb;
BEGIN
  v_blocked:=false;
  BEGIN PERFORM public.transition_learning_content_review(v_review,2,'approve',v_author,'Self approval must fail');
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Academic reviewer access required%' OR SQLERRM LIKE 'Authors cannot review%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Self approval was accepted'; END IF;
  v_blocked:=false;
  BEGIN PERFORM public.transition_learning_content_review(v_review,2,'approve',v_publisher,'Unassigned reviewer cannot approve');
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Academic reviewer access required%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Publisher bypassed reviewer decision'; END IF;
  v_result:=public.transition_learning_content_review(v_review,2,'reject',v_reviewer,'Reject first draft because its rationale needs correction.');
  IF v_result->>'state'<>'rejected' THEN RAISE EXCEPTION 'Rejection failed'; END IF;
  v_blocked:=false;
  BEGIN PERFORM public.transition_learning_content_review(v_review,3,'resubmit',v_author,'Do not resubmit a rejected immutable version.');
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Create a new immutable revision%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Rejected version was resubmitted without a new revision'; END IF;

  v_snapshot:=jsonb_set(v_snapshot,'{summary}','"Revised synthetic summary"');
  v_review:=public.create_lesson_draft_revision(v_lesson,v_author,v_snapshot,'second synthetic revision',v_author);
  v_result:=public.transition_learning_content_review(v_review,0,'submit',v_author,'resubmission');
  v_result:=public.transition_learning_content_review(v_review,1,'assign',v_publisher,'reassign reviewer',v_reviewer);
  v_result:=public.transition_learning_content_review(v_review,2,'request_revision',v_reviewer,'Please clarify the synthetic objective and retain source provenance.');
  IF v_result->>'state'<>'revision_requested' THEN RAISE EXCEPTION 'Revision request failed'; END IF;

  v_snapshot:=jsonb_set(v_snapshot,'{summary}','"Final synthetic summary"');
  v_review:=public.create_lesson_draft_revision(v_lesson,v_author,v_snapshot,'third synthetic revision',v_author);
  v_result:=public.transition_learning_content_review(v_review,0,'submit',v_author,'final resubmission');
  v_result:=public.transition_learning_content_review(v_review,1,'assign',v_publisher,'assign final independent reviewer',v_reviewer);
  v_result:=public.transition_learning_content_review(v_review,2,'approve',v_reviewer,'Synthetic reviewer confirms test-only lesson structure.');
  IF v_result->>'state'<>'approved' THEN RAISE EXCEPTION 'Approval failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.learning_content_reviews WHERE id=v_review AND approved_by=v_reviewer AND decided_at IS NOT NULL)
    OR NOT EXISTS(SELECT 1 FROM public.learning_content_review_events WHERE review_id=v_review AND action='approve' AND length(trim(comment))>=10) THEN
    RAISE EXCEPTION 'Approval decision attribution, timestamp, or comment missing';
  END IF;
  v_snapshot:=jsonb_set(v_snapshot,'{summary}','"Newer unreviewed synthetic revision"');
  PERFORM public.create_lesson_draft_revision(v_lesson,v_author,v_snapshot,'revision created after approval',v_author);
  v_blocked:=false;
  BEGIN PERFORM public.transition_learning_content_review(v_review,3,'publish',v_publisher,'Stale content revision must not publish.');
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Only latest approved revision may be published%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Approval for an outdated revision remained publishable'; END IF;

  v_snapshot:=jsonb_set(v_snapshot,'{summary}','"Final synthetic summary"');
  v_review:=public.create_lesson_draft_revision(v_lesson,v_author,v_snapshot,'fourth synthetic revision',v_author);
  v_result:=public.transition_learning_content_review(v_review,0,'submit',v_author,'submit final version');
  v_result:=public.transition_learning_content_review(v_review,1,'assign',v_publisher,'assign final independent reviewer',v_reviewer);
  v_result:=public.transition_learning_content_review(v_review,2,'approve',v_reviewer,'Synthetic reviewer approves the exact final revision.');
  IF v_result->>'state'<>'approved' THEN RAISE EXCEPTION 'Latest revision approval failed'; END IF;
  v_result:=public.transition_learning_content_review(v_review,2,'publish',v_publisher,'stale state version');
  IF v_result->>'error'<>'stale_decision' THEN RAISE EXCEPTION 'Stale publication decision was accepted'; END IF;
  v_result:=public.transition_learning_content_review(v_review,3,'publish',v_publisher,'Authorized synthetic publication');
  IF v_result->>'state'<>'published' THEN RAISE EXCEPTION 'Publication failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.learning_lessons WHERE id=v_lesson AND status='published' AND verification_status='verified')
    OR NOT EXISTS(SELECT 1 FROM public.lesson_revisions WHERE id=(SELECT revision_id FROM public.learning_content_reviews WHERE id=v_review) AND revision_status='published') THEN
    RAISE EXCEPTION 'Published lesson pointer/status not updated';
  END IF;
  v_blocked:=false;
  BEGIN UPDATE public.lesson_revisions SET content_snapshot=jsonb_set(content_snapshot,'{summary}','"tampered"')
    WHERE id=(SELECT revision_id FROM public.learning_content_reviews WHERE id=v_review);
  EXCEPTION WHEN OTHERS THEN v_blocked:=SQLERRM LIKE 'Submitted lesson revision is immutable%'; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Published lesson revision content was mutable'; END IF;
  IF (SELECT count(*) FROM public.learning_content_review_events WHERE revision_id=(SELECT revision_id FROM public.learning_content_reviews WHERE id=v_review))<>4 THEN
    RAISE EXCEPTION 'Review event trail incomplete';
  END IF;
  PERFORM set_config('academic_test.revision',(SELECT revision_id::text FROM public.learning_content_reviews WHERE id=v_review),true);
  PERFORM set_config('academic_test.card_owner',current_setting('academic_test.learner'),true);
END
$decisions$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('academic_test.learner'),true);
DO $published_visibility$
DECLARE v_practice jsonb; v_deck uuid; v_card uuid;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.learning_lessons WHERE id=current_setting('academic_test.lesson')::uuid)
    OR NOT EXISTS(SELECT 1 FROM public.lesson_revisions WHERE id=current_setting('academic_test.revision')::uuid) THEN
    RAISE EXCEPTION 'Published approved lesson not learner-visible'; END IF;
  IF EXISTS(SELECT 1 FROM public.learning_content_reviews) THEN RAISE EXCEPTION 'Learner can read academic review workflow'; END IF;
  v_practice:=public.create_lesson_practice(current_setting('academic_test.lesson')::uuid);
  IF v_practice->>'ok'<>'true' THEN RAISE EXCEPTION 'Published revision practice unavailable'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.review_session_lesson_sources WHERE review_session_id=(v_practice->>'sessionId')::uuid
    AND revision_id=current_setting('academic_test.revision')::uuid) THEN RAISE EXCEPTION 'Practice provenance uses a different revision'; END IF;
  INSERT INTO public.flashcard_decks(owner_id,title,source_type) VALUES(auth.uid(),'Synthetic reviewed lesson','lesson') RETURNING id INTO v_deck;
  INSERT INTO public.flashcards(owner_id,deck_id,front,back,source_type,source_lesson_id,source_lesson_revision_id,knowledge_check_index)
    VALUES(auth.uid(),v_deck,'Synthetic question','Synthetic answer','lesson',current_setting('academic_test.lesson')::uuid,current_setting('academic_test.revision')::uuid,1) RETURNING id INTO v_card;
  PERFORM set_config('academic_test.card',v_card::text,true);
END
$published_visibility$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $adaptive$
DECLARE v_bundle jsonb;
BEGIN
  v_bundle:=public.read_adaptive_bundle(current_setting('academic_test.learner')::uuid);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_bundle->'lessons') x WHERE x->>'id'=current_setting('academic_test.lesson'))
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_bundle->'flashcards') x WHERE x->>'id'=current_setting('academic_test.card')) THEN
    RAISE EXCEPTION 'Published lesson or eligible flashcard absent from adaptive sources';
  END IF;
END
$adaptive$;
ROLLBACK;
