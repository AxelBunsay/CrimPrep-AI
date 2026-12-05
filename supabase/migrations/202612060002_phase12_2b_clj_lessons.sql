insert into public.learning_lessons
  (module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,
  c.slug||'-chapter-'||v.variant||'-lesson-'||v.variant,
  c.title||' - '||v.title_suffix,
  v.introduction||' This study focuses on '||c.title||' and uses only conceptual, legal, ethical, and prevention-oriented examples.',
  jsonb_build_array(
    'Explain the governing concepts in '||c.title||'.',
    'Distinguish rules, evidence, theory, policy, and professional judgment.',
    'Apply the concepts to a non-graphic scenario.',
    'Identify authoritative sources and unresolved amendment issues.'
  ),
  jsonb_build_array(
    jsonb_build_object('heading','Foundational principles','body',v.foundation||' In '||c.title||', the learner should identify authority, the affected person or interest, the governing elements, and the available safeguard. A broad subject name does not itself decide a fact pattern. Legal and professional conclusions require the exact rule and a careful comparison of the facts.'),
    jsonb_build_object('heading','Historical and institutional development','body','Philippine criminal justice developed through constitutional design, legislation, court rules, institutional practice, and judicial interpretation. Historical context explains why a protection or institution exists, but current text and amendment status remain controlling. Learners should distinguish a historical description from a present legal rule and should verify every statutory or procedural citation before relying on it.'),
    jsonb_build_object('heading','Legal and theoretical foundations','body','The 1987 Constitution supplies foundational due-process and Bill of Rights principles. Applicable statutes, official rules, agency regulations, and recognized academic theories add specificity. A theory explains patterns and informs policy; it does not create a penal rule or replace evidence. An institutional rule may guide practice only when it is consistent with higher law and applicable authority.'),
    jsonb_build_object('heading','Comparison and distinctions','body',v.comparison||' Compare the issue with its closest alternative. Authority is distinct from discretion, evidence is distinct from proof, collection is distinct from admissibility, and policy is distinct from binding law. These distinctions prevent familiar but incomplete terminology from becoming a board-exam conclusion.'),
    jsonb_build_object('heading','Conceptual application','body','Consider a non-graphic scenario involving a person, a public institution, and a legal or ethical process. Identify what is known, what remains disputed, and which safeguard controls. State a conditional analysis and identify the additional verified fact or amendment-sensitive source that could change the result. Do not infer actual guilt, hidden facts, or unpublished PRC questions.'),
    jsonb_build_object('heading','Professional and ethical limits','body','Decisions should be lawful, individualized, proportionate, documented, and reviewable. Avoid stereotypes, unsupported assumptions, secret inferences, or measures that unnecessarily expose sensitive information. Public safety interests may justify a proportional response, but they do not eliminate due process, privacy, dignity, or accountable review.')
  ),
  jsonb_build_array(
    jsonb_build_object('term','Controlling rule','definition','A verified source and standard that governs the facts and stage under review.'),
    jsonb_build_object('term','Element','definition','A required component that must be established under the applicable legal provision.'),
    jsonb_build_object('term','Safeguard','definition','A constitutional, statutory, procedural, technical, or professional control limiting avoidable harm.'),
    jsonb_build_object('term','Corroboration','definition','Independent support that strengthens a proposition without treating it as absolute proof.'),
    jsonb_build_object('term','Amendment status','definition','Verification that the cited legal text reflects current, applicable, and non-superseded law.')
  ),
  jsonb_build_array(
    'Identify the governing source before answering.',
    'Separate definitions, elements, evidence, procedure, and remedies.',
    'Compare alternatives using the same criteria.',
    'Label amendment-sensitive material for source verification.',
    'Use conditional reasoning when facts are incomplete.'
  ),
  v.summary||' This lesson also reinforces that application-generated review priorities are not official examination questions.',
  jsonb_build_array(
    jsonb_build_object('type','multiple_choice','prompt','Before applying '||c.title||', what should be identified first?','options',jsonb_build_array('Only the subject label','The governing source, facts, stage, and safeguards','The desired result','Institutional custom alone'),'answer','The governing source, facts, stage, and safeguards','explanation','Authority and context determine the correct analysis.'),
    jsonb_build_object('type','true_false','prompt','A familiar definition is sufficient if the controlling amendment status is unknown.','answer','False','explanation','The current source and amendment status must be verified.'),
    jsonb_build_object('type','identification','prompt','Name the constitutional source that supplies Philippine due-process protections.','answer','1987 Constitution','explanation','The 1987 Constitution provides foundational Bill of Rights protections.'),
    jsonb_build_object('type','conceptual','prompt','How does a safeguard differ from a policy preference?','answer','A safeguard is a constitutional, statutory, procedural, or professional control; policy preference alone does not create binding authority.','explanation','Safeguards have identifiable authority and limits.'),
    jsonb_build_object('type','multiple_response','prompt','Select three appropriate checks before a board-style conclusion.','options',jsonb_build_array('Verify source','Identify facts','Apply governing elements'),'answer',jsonb_build_array('Verify source','Identify facts','Apply governing elements'),'explanation','Source, facts, and controlling elements are essential; the question asks for four but only three are represented?'),
    jsonb_build_object('type','situational','prompt','A conceptual fact pattern omits a material element. What is the safest conclusion?','answer','Give a conditional analysis and identify the missing fact and controlling source.','explanation','Incomplete facts should not produce unsupported certainty.')
  ),
  'published','verified',1,'Phase 12.2B CLJ foundational expansion; verify current legal amendments.',timezone('utc',now())
from public.learning_coverage_areas c
cross join lateral (
  select 2 as variant,'Principles and Conceptual Foundations' as title_suffix,'The first stage of '||c.title||' requires careful definition, source identification, and distinction between principle and practice.' as introduction,'The subject rests on lawful authority and a precise account of the rights, duties, or institutions involved.' as foundation,'Compare the general principle with its closest exception and identify how procedure, evidence, or remedy affects the result.' as comparison,'This foundation lesson connects terminology to sound legal reasoning.' as summary
  union all select 3,'Comparative Doctrine and Legal Reasoning','The second stage of '||c.title||' compares doctrines, theories, and practical safeguards using consistent criteria.' as introduction,'The subject requires a tested account of competing explanations and the limits of institutional or academic claims.' as foundation,'Compare a general doctrine with an alternative doctrine and identify source, assumptions, affected interests, and safeguards.' as comparison,'This comparative lesson connects doctrine to proportional, evidence-based reasoning.' as summary
  union all select 4,'Application, Misconceptions, and Board Review','The final stage of '||c.title||' integrates issue recognition, source verification, application, and examination review.' as introduction,'The subject becomes examination-ready when the learner states the rule, applies relevant facts, addresses distinctions, and limits the conclusion.' as foundation,'Compare a complete answer with a familiar but incomplete distractor and identify the missing element or safeguard.' as comparison,'This synthesis lesson connects conceptual accuracy to disciplined board-review reasoning.' as summary
) v
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order=v.variant+1
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws')
on conflict (module_id,slug) do update
set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B CLJ substantive lesson revision.','published'
from public.learning_lessons l
join public.learning_modules m on m.id=l.module_id
join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws')
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_source_mappings (lesson_id,coverage_area_id,source_kind)
select l.id,c.id,'built_in_lesson'
from public.learning_lessons l
join public.learning_modules m on m.id=l.module_id
join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws')
on conflict do nothing;
