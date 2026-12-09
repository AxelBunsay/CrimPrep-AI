-- Read-only record-level source audit. No user records or private materials.
with legacy_bank as (
with candidates as (
 select k.id, l.id lesson_id,r.id revision_id,r.version revision_version,l.title lesson_title,l.slug lesson_slug,
 s.id subject_id,s.official_name subject_name,s.subject_code,c.id coverage_id,c.title coverage_title,c.slug coverage_slug,
 q.value question,k.cognitive_level_id,k.classification_status,
 md5(jsonb_build_array(q.value->>'type',lower(trim(q.value->>'prompt')),q.value->'options')::text) fingerprint
 from public.learning_lessons l
 join public.learning_modules m on m.id=l.module_id and m.status='published'
 join public.learning_coverage_areas c on c.id=m.coverage_area_id
 join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
 join public.lesson_revisions r on r.lesson_id=l.id and r.version=l.source_version and r.revision_status='published'
 cross join lateral jsonb_array_elements(l.knowledge_checks) with ordinality q(value,idx)
 join public.lesson_knowledge_check_mappings k on k.lesson_id=l.id and k.revision_id=r.id and k.check_index=q.idx
 where l.status='published' and l.verification_status='verified'
 and q.value->>'type' in ('multiple_choice','true_false','multiple_response','identification')
 and length(trim(q.value->>'prompt'))>0 and q.value->'answer' is not null
 and exists(select 1 from public.competency_lesson_mappings x where x.lesson_id=l.id and x.revision_id=r.id)
 and exists(select 1 from public.lesson_references x join public.academic_references a on a.id=x.reference_id and a.verification_status='verified' where x.lesson_id=l.id)
), usable as (
 select fingerprint from candidates group by fingerprint
 having count(distinct subject_id)=1 and count(distinct (question->'answer')::text)=1
)
select distinct on (b.fingerprint) b.* from candidates b join usable u using(fingerprint)
order by b.fingerprint,b.lesson_id,b.id
)
select coalesce(json_agg(x order by x.mapping_id),'[]'::json) from (
select k.id mapping_id,k.lesson_id,k.revision_id,k.check_index,k.prompt mapping_prompt,k.question_type mapping_type,k.cognitive_level_id,k.classification_status,
 l.title lesson_title,l.status lesson_status,l.verification_status,l.source_version,l.knowledge_checks->(k.check_index-1) question,
 m.status module_status,c.id coverage_id,c.title coverage_title,s.id subject_id,s.subject_code,s.official_name subject_name,
 r.version revision_version,r.revision_status,
 exists(select 1 from legacy_bank b where b.id=k.id) previous_eligible,
 (select coalesce(json_agg(json_build_object('id',cm.competency_id,'title',ec.title,'subjectId',ec.blueprint_subject_id,'revisionId',cm.revision_id) order by cm.id),'[]'::json) from public.competency_lesson_mappings cm join public.exam_competencies ec on ec.id=cm.competency_id where cm.lesson_id=l.id and cm.revision_id=k.revision_id) competencies,
 (select coalesce(json_agg(json_build_object('referenceId',a.id,'title',a.title,'url',a.source_url,'locator',lr.citation_label,'revisionDate',a.published_on,'verificationStatus',a.verification_status) order by a.id),'[]'::json) from public.lesson_references lr join public.academic_references a on a.id=lr.reference_id where lr.lesson_id=l.id) sources
from public.lesson_knowledge_check_mappings k
left join public.learning_lessons l on l.id=k.lesson_id
left join public.learning_modules m on m.id=l.module_id
left join public.learning_coverage_areas c on c.id=m.coverage_area_id
left join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
left join public.lesson_revisions r on r.id=k.revision_id
) x;
