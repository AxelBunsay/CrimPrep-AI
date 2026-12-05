insert into public.academic_references
(reference_code,title,publisher,published_on,source_url,source_type,verification_status,verification_note,verified_at)
values
('1987-philippine-constitution','1987 Constitution of the Republic of the Philippines','Official Gazette','1987-02-02','https://www.officialgazette.gov.ph/constitutions/1987-constitution/','constitution','verified','Official constitutional text.',timezone('utc',now())),
('rules-of-court-rule-128','Rules of Court, Rule 128 - Evidence','Supreme Court of the Philippines',null,'https://lawphil.net/courts/rules/rules_of_evidence.html','official_rule','verified','Official evidence rules reference; verify current amendments.',timezone('utc',now())),
('ra-9165-dangerous-drugs','Republic Act No. 9165, Comprehensive Dangerous Drugs Act','Official Gazette','2002-06-07','https://www.officialgazette.gov.ph/2002/06/07/republic-act-no-9165-s-2002/','statute','verified','Dangerous-substance evidence framework; verify current amendments.',timezone('utc',now())),
('ra-10591-firearms','Republic Act No. 10591, Comprehensive Firearms and Ammunition Regulation Act','Official Gazette','2013-05-29','https://www.officialgazette.gov.ph/2013/05/29/republic-act-no-10591-s-2013/','statute','verified','Firearms regulation reference; no operational handling content.',timezone('utc',now())),
('ra-10173-data-privacy','Republic Act No. 10173, Data Privacy Act','Official Gazette','2012-08-15','https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173-s-2012/','statute','verified','Personal and medical evidence privacy reference.',timezone('utc',now()))
on conflict(reference_code) do update set title=excluded.title,source_url=excluded.source_url,verification_status=excluded.verification_status,verification_note=excluded.verification_note,verified_at=excluded.verified_at;

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-2','Scientific Method, Evidence Limits, and Validity','A subject-specific chapter on controlled comparison, uncertainty, and admissible reporting.',2,'published'
from public.learning_coverage_areas c where c.slug like 'fs-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-3','Forensic Reporting, Ethics, and Review','A subject-specific synthesis chapter on traceable reports, limitations, peer review, and non-graphic application.',3,'published'
from public.learning_coverage_areas c where c.slug like 'fs-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
(module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,c.slug||'-chapter-'||m.sort_order||'-lesson-1',v.title,v.introduction,
jsonb_build_array('Explain the forensic purpose of '||c.title||'.','Separate source, comparison, validation, and reporting.','Describe limitations and ethical safeguards.','Apply conceptual examples without operational harm.'),
jsonb_build_array(
 jsonb_build_object('heading','Foundations','body',v.foundation),
 jsonb_build_object('heading','Scientific method and evidentiary validity','body','Forensic practice requires defined questions, validated methods, controlled observations, traceability, uncertainty statements, and independent review where appropriate. Legal admissibility and scientific validity are related but distinct. A report should identify assumptions and the limits of inference.'),
 jsonb_build_object('heading','Comparison and interpretation','body','Compare the known and questioned sources using documented criteria and recognized methods. A similarity does not always establish identity; a difference may reflect condition, quality, or sampling. Interpretation should be based on method reliability rather than confidence language alone.'),
 jsonb_build_object('heading','Legal and ethical safeguards','body','Evidence handling and privacy remain subject to the Constitution, Rules of Court, criminal statutes, and applicable institutional requirements. Reports must avoid overstating certainty, concealment, bias, or conclusions outside competence.'),
 jsonb_build_object('heading','Conceptual application','body','Consider a non-graphic comparison or toxicological, document, fingerprint, or medico-legal fact pattern. Identify the source, method, control, uncertainty, and need for corroboration. Exclude weapon construction, harmful handling, evasion, or other operational instructions.'),
 jsonb_build_object('heading','Common misconceptions','body','A forensic method is not infallible merely because it is scientific; a database match is not identity by itself; and a statistical or visual similarity does not remove all uncertainty. Chain of custody, method validation, and report language remain essential.')
),
jsonb_build_array(
 jsonb_build_object('term','Validation','definition','Evidence that a method is fit for the intended purpose under defined conditions.'),
 jsonb_build_object('term','Known source','definition','A source with a documented provenance or origin used for comparison.'),
 jsonb_build_object('term','Questioned source','definition','A source whose origin or significance remains to be examined.'),
 jsonb_build_object('term','Uncertainty','definition','A reasoned limitation or range that prevents unsupported certainty.'),
 jsonb_build_object('term','Peer review','definition','Independent review that examines method, records, reasoning, and reporting within an appropriate scope.')
),
jsonb_build_array('State the scientific question before choosing the method.','Validate and document the method and controls.','Distinguish similarity from identification.','Disclose uncertainty and prohibited operational gaps.'),v.summary,
jsonb_build_array(
 jsonb_build_object('type','multiple_choice','prompt','What makes a forensic similarity meaningful?','options',jsonb_build_array('The label of the discipline','Validated method, controlled comparison, traceable source, and stated limits','Public confidence','A single visual feature'),'answer','Validated method, controlled comparison, traceable source, and stated limits','explanation','Meaning depends on method and evidence quality.'),
jsonb_build_object('type','true_false','prompt','A forensic result should always be stated as absolute certainty.','answer','False','explanation','Qualified uncertainty is scientifically and ethically necessary.'),
jsonb_build_object('type','identification','prompt','Name the official legal framework that regulates evidence admissibility in criminal proceedings.','answer','The Constitution and Rules of Court','explanation','The exact evidentiary rule depends on the issue and stage.'),
jsonb_build_object('type','conceptual','prompt','Why can two sources appear similar without establishing identity?','answer','Similarity may be incomplete, ambiguous, or explained by shared or coincidental features.','explanation','Identity requires an appropriately validated comparison and limits.'),
jsonb_build_object('type','multiple_response','prompt','Select three requirements of responsible forensic reporting.','options',jsonb_build_array('Method scope','Uncertainty','Traceability','Unsupported certainty'),'answer',jsonb_build_array('Method scope','Uncertainty','Traceability'),'explanation','Reports must describe what was done, with limits and records.'),
jsonb_build_object('type','situational','prompt','A forensic comparison lacks a valid control. What should happen?','answer','Limit or suspend interpretation and explain the missing control rather than overstating the result.','explanation','Controls are essential for method validity.')
),'published','verified',2,'Phase 12.2B Forensic Science expansion.',timezone('utc',now())
from public.learning_coverage_areas c
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order>1
cross join lateral (
 select
 case c.slug
 when 'fs-criminalistics' then 'Foundations of Criminalistics and Scientific Evidence'
 when 'fs-crime-scene' then 'Forensic Scene Processing and Preservation'
 when 'fs-personal-identification' then 'Personal Identification and Comparison Limits'
 when 'fs-ballistics' then 'Firearm and Toolmark Evidence: Comparative Principles'
 when 'fs-document-examination' then 'Questioned Document Examination and Authentication'
 when 'fs-toxicology' then 'Forensic Toxicology and Dangerous-Substance Evidence'
 else 'Medico-Legal Investigation and Interdisciplinary Evidence' end title,
 'This lesson introduces '||c.title||' through validated comparison, lawful custody, careful report language, and non-operational forensic reasoning.' introduction,
 case c.slug
 when 'fs-criminalistics' then 'Criminalistics applies scientific disciplines to legally relevant questions without treating science as a substitute for admissibility.'
 when 'fs-crime-scene' then 'Scene processing protects context, source integrity, documentation, and controlled access.'
 when 'fs-personal-identification' then 'Personal identification requires a validated comparative method and stated limitations.'
 when 'fs-ballistics' then 'Firearm and toolmark evidence is comparative and does not authorize operational weapons instruction.'
 when 'fs-document-examination' then 'Document examination compares features and context while avoiding unsupported authorship conclusions.'
 when 'fs-toxicology' then 'Toxicology interpretation considers substance, exposure, specimen quality, and medical context without operational handling guidance.'
 else 'Medico-legal investigation integrates medical findings, scene context, records, and appropriate expertise.' end foundation,
 c.title||' requires controlled methods and report language that distinguishes source, method, comparison, and conclusion.' summary
) v
where c.slug like 'fs-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B Forensic Science expansion.','published'
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'fs-%'
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_references (lesson_id,reference_id,citation_label)
select l.id,r.id,
 case r.reference_code
  when '1987-philippine-constitution' then '1987 Constitution, due-process and privacy provisions'
  when 'rules-of-court-rule-128' then 'Rules of Court, Rule 128'
  when 'ra-9165-dangerous-drugs' then 'Republic Act No. 9165'
  when 'ra-10591-firearms' then 'Republic Act No. 10591'
  else r.title
 end
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
 select id,reference_code,title from public.academic_references
 where (
  c.slug='fs-toxicology' and reference_code in ('1987-philippine-constitution','ra-9165-dangerous-drugs','ra-10173-data-privacy','rules-of-court-rule-128')
  or c.slug='fs-ballistics' and reference_code in ('1987-philippine-constitution','ra-10591-firearms','rules-of-court-rule-128')
  or c.slug not in ('fs-toxicology','fs-ballistics') and reference_code in ('1987-philippine-constitution','rules-of-court-rule-128','ra-10173-data-privacy')
 )
) r
on conflict (lesson_id,reference_id) do nothing;
