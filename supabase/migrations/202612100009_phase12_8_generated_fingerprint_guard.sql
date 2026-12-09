-- Stored generated values are computed after BEFORE triggers. Their immutable input remains guarded.
create or replace function public.guard_question_quality_version() returns trigger
language plpgsql security invoker set search_path='' as $$
declare reviewer_scope text;
begin
 if tg_op='INSERT' then
  if new.state<>'draft' or new.state_version<>0 or new.validation is not null or new.approved_by is not null then raise exception 'New revisions must start as unvalidated drafts'; end if;
  if new.parent_id is not null and not exists(select 1 from public.question_quality_versions p where p.id=new.parent_id and p.lineage_id=new.lineage_id and new.version=p.version+1 and p.test_owner is not distinct from new.test_owner) then raise exception 'Invalid revision lineage'; end if;
  return new;
 end if;
 if (to_jsonb(new)-array['fingerprint','state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) is distinct from
    (to_jsonb(old)-array['fingerprint','state','state_version','validation','approved_by','approval_checklist','review_note','last_actor']) then raise exception 'Question content is immutable; create another revision'; end if;
 if new.state_version<>old.state_version+1 or not (
 (old.state='draft' and new.state='validation_pending') or
 (old.state='validation_pending' and new.state in ('validation_failed','requires_academic_review')) or
 (old.state='validation_failed' and new.state='validation_pending') or
 (old.state='requires_academic_review' and new.state in ('approved','validation_pending','retired')) or
 (old.state='approved' and new.state in ('published','retired')) or
 (old.state='published' and new.state='retired')) then raise exception 'Invalid or stale review transition'; end if;
 if new.state in ('requires_academic_review','approved','published') and
 (new.validation->>'validatorVersion' is distinct from 'structural-v1' or new.validation->>'structuralPass' is distinct from 'true' or new.validation->>'academicVerified' is distinct from 'false') then raise exception 'Passing structural evidence required; it is not academic verification'; end if;
 if new.state in ('approved','published','retired') then
  select scope into reviewer_scope from public.question_quality_reviewers where user_id=new.last_actor;
  if reviewer_scope is null or (reviewer_scope='synthetic' and new.test_owner is distinct from new.last_actor) then raise exception 'Designated academic reviewer required'; end if;
  if length(trim(coalesce(new.review_note,'')))<30 then raise exception 'A substantive review note is required'; end if;
 end if;
 if new.state in ('approved','published') then
  if new.approved_by is null or not exists(select 1 from public.question_quality_reviewers r where r.user_id=new.approved_by and (r.scope='academic' or new.test_owner=r.user_id)) then raise exception 'Recorded academic approval required'; end if;
  if exists(select 1 from unnest(array['factualAccuracy','answerDefensibility','sourceCurrency','subjectAlignment','competencyAlignment','cognitiveClassification','difficultyBasis','duplicatePurpose','originality','academicSafety']) k where new.approval_checklist->>k is distinct from 'true') then raise exception 'Complete academic review attestation required'; end if;
  if not exists(select 1 from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id join public.lesson_revisions r on r.lesson_id=l.id and r.id=new.revision_id where l.id=new.lesson_id and r.version=l.source_version and r.revision_status='published' and l.status='published' and l.verification_status='verified' and m.status='published' and c.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Current published curriculum alignment required'; end if;
  if not exists(select 1 from public.competency_lesson_mappings c join public.exam_competencies e on e.id=c.competency_id where c.lesson_id=new.lesson_id and c.revision_id=new.revision_id and c.competency_id=(new.question->>'competencyId')::uuid and e.blueprint_subject_id=(new.question->>'subjectId')::uuid) then raise exception 'Revision-linked competency alignment required'; end if;
  if not exists(select 1 from public.bloom_cognitive_levels b where b.id=(new.question->>'bloomLevelId')::uuid) then raise exception 'Cognitive classification required'; end if;
 end if;
 return new;
end $$;
