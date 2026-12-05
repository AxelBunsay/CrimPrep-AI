insert into public.academic_references
  (reference_code, title, publisher, published_on, source_url, source_type, verification_status, verification_note, verified_at)
values
  ('1987-philippine-constitution', '1987 Constitution of the Republic of the Philippines', 'Official Gazette', '1987-02-02', 'https://www.officialgazette.gov.ph/constitutions/1987-constitution/', 'constitution', 'verified', 'Official constitutional text.', timezone('utc', now())),
  ('pnpsaeo-manual', 'PNP Police Operational Procedures', 'Philippine National Police', null, 'https://pnp.gov.ph/', 'official_publication', 'verified', 'Official PNP portal; specific manuals and revisions must be checked against the current controlled copy.', timezone('utc', now())),
  ('dilg-ombudsman-principles', 'Department of the Interior and Local Government and government accountability resources', 'Department of the Interior and Local Government', null, 'https://dilg.gov.ph/', 'official_publication', 'verified', 'Official agency portal supporting policy and public-accountability topics.', timezone('utc', now())),
  ('ra-6975-dilg-act', 'Republic Act No. 6975', 'Official Gazette', '1990-12-13', 'https://www.officialgazette.gov.ph/1990/12/13/republic-act-no-6975-s-1990/', 'statute', 'verified', 'Legal source for police and public-safety institutional foundations; verify amendments and consolidated text.', timezone('utc', now())),
  ('ra-8551-pnp-act', 'Republic Act No. 8551, PNP Reform and Reorganization Act', 'Official Gazette', '1998-02-25', 'https://www.officialgazette.gov.ph/1998/02/25/republic-act-no-8551-s-1998/', 'statute', 'verified', 'Legal source for PNP organization and reform; verify implementing rules and later amendments.', timezone('utc', now())),
  ('ra-10591-firearms-law', 'Republic Act No. 10591, Comprehensive Firearms and Ammunition Regulation Act', 'Official Gazette', '2013-05-29', 'https://www.officialgazette.gov.ph/2013/05/29/republic-act-no-10591-s-2013/', 'statute', 'verified', 'Authoritative statutory reference for firearms regulation; operational handling is excluded.', timezone('utc', now())),
  ('ra-9165-dangerous-drugs-act', 'Republic Act No. 9165, Comprehensive Dangerous Drugs Act', 'Official Gazette', '2002-06-07', 'https://www.officialgazette.gov.ph/2002/06/07/republic-act-no-9165-s-2002/', 'statute', 'verified', 'Authoritative statutory reference for dangerous-drugs policy and chain-of-custody concepts.', timezone('utc', now())),
  ('ra-10175-cybercrime', 'Republic Act No. 10175, Cybercrime Prevention Act', 'Official Gazette', '2012-09-12', 'https://www.officialgazette.gov.ph/2012/09/12/republic-act-no-10175-s-2012/', 'statute', 'verified', 'Authoritative statutory reference for cybercrime categories and procedure; verify amendments and jurisprudence.', timezone('utc', now())),
  ('ra-10173-data-privacy', 'Republic Act No. 10173, Data Privacy Act', 'Official Gazette', '2012-08-15', 'https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173-s-2012/', 'statute', 'verified', 'Official privacy reference for lawful handling of personal and investigative information.', timezone('utc', now())),
  ('ra-9344-juvenile-justice', 'Republic Act No. 9344, Juvenile Justice and Welfare Act', 'Official Gazette', '2006-04-28', 'https://www.officialgazette.gov.ph/2006/04/28/republic-act-no-9344-s-2006/', 'statute', 'verified', 'Authoritative child-justice reference; verify amendments under RA 10630.', timezone('utc', now())),
  ('ra-10592-sentencing', 'Republic Act No. 10592, Good Conduct Time Allowance amendments', 'Official Gazette', '2013-05-24', 'https://www.officialgazette.gov.ph/2013/05/24/republic-act-no-10592-s-2013/', 'statute', 'verified', 'Authoritative sentencing and custody administration reference; verify implementing and judicial guidance.', timezone('utc', now())),
  ('ra-11313-safe-spaces', 'Republic Act No. 11313, Safe Spaces Act', 'Official Gazette', '2019-04-17', 'https://www.officialgazette.gov.ph/2019/04/17/republic-act-no-11313-s-2019/', 'statute', 'verified', 'Reference for ethical workplace and public-space prevention concepts.', timezone('utc', now())),
  ('ra-11055-national-id', 'Republic Act No. 11055, Philippine Identification System Act', 'Official Gazette', '2018-08-06', 'https://www.officialgazette.gov.ph/2018/08/06/republic-act-no-11055-s-2018/', 'statute', 'verified', 'Reference for lawful identity systems and privacy controls.', timezone('utc', now()))
on conflict (reference_code) do update set title=excluded.title, source_url=excluded.source_url, verification_status=excluded.verification_status, verification_note=excluded.verification_note, verified_at=excluded.verified_at;

insert into public.learning_coverage_areas
  (blueprint_subject_id, slug, title, description, sort_order, verification_status)
select s.id, c.slug, c.title, c.description, c.sort_order, 'pending_verification'
from public.exam_blueprint_subjects s
cross join (values
  ('lea-administration', 'Police Administration and Organization', 'Administrative structure, command responsibility, and accountability in public safety organizations.', 1),
  ('lea-planning', 'Police Planning and Operations Management', 'Planning, resource allocation, operational coordination, and evaluation.', 2),
  ('lea-personnel', 'Personnel Administration and Human Resources', 'Recruitment, training, wellness, performance, and professional standards.', 3),
  ('lea-community', 'Community Relations and Public Safety', 'Partnership, communication, legitimacy, and prevention-oriented community work.', 4),
  ('lea-ethics', 'Police Ethics and Discipline', 'Integrity, human rights, discipline, and lawful professional conduct.', 5),
  ('lea-crisis', 'Crisis and Incident Coordination', 'Conceptual incident coordination, public communication, and inter-agency accountability.', 6),
  ('cdi-crime-scene', 'Crime Scene Management', 'Systematic, lawful scene response, documentation, and evidence preservation concepts.', 1),
  ('cdi-evidence', 'Physical Evidence and Chain of Custody', 'Recognition, collection authority, preservation, transfer, and documentation principles.', 2),
  ('cdi-identification', 'Identification and Comparison', 'Conceptual comparison of persons, objects, impressions, and records.', 3),
  ('cdi-interviews', 'Interview and Information Gathering', 'Voluntary, ethical, rights-respecting interviewing and source-recording concepts.', 4),
  ('cdi-case-development', 'Case Development and Reconstruction', 'Evidence integration, hypotheses, corroboration, and investigative reasoning.', 5),
  ('cdi-special-investigations', 'Specialized Investigation Principles', 'Conceptual safeguards for sensitive, organized, and multi-agency investigations.', 6),
  ('cdi-traffic', 'Traffic and Accident Investigation', 'Public-safety documentation of traffic incidents and collision evidence.', 7),
  ('cdi-cybercrime', 'Cybercrime Investigation Fundamentals', 'Lawful digital evidence preservation, privacy, reporting, and jurisdiction concepts.', 8),
  ('fs-criminalistics', 'Foundations of Criminalistics', 'The scientific method and controlled application of forensic disciplines.', 1),
  ('fs-crime-scene', 'Forensic Scene Processing', 'Conceptual documentation, contamination prevention, and evidentiary integrity.', 2),
  ('fs-personal-identification', 'Personal Identification', 'Fingerprint and other identification science with limits and human-rights safeguards.', 3),
  ('fs-ballistics', 'Firearm and Toolmark Evidence', 'Comparative and evidentiary principles without operational weapons instruction.', 4),
  ('fs-document-examination', 'Questioned Document Examination', 'Conceptual document comparison, authentication, and forensic reporting.', 5),
  ('fs-toxicology', 'Forensic Toxicology and Dangerous Substances', 'Testing concepts, chain of custody, limits, and prevention-oriented policy.', 6),
  ('fs-medicolegal', 'Medico-Legal Investigation', 'Conceptual death investigation, injury interpretation, and judicial cooperation.', 7),
  ('crim-theories', 'Criminological Theories', 'Major explanatory theories, assumptions, evidence, and policy implications.', 1),
  ('crim-research', 'Criminological Research and Ethics', 'Research design, evidence quality, confidentiality, and responsible interpretation.', 2),
  ('crim-victimology', 'Victimology and Victim Protection', 'Victim vulnerability, support, rights, trauma-informed practice, and prevention.', 3),
  ('crim-juvenile', 'Juvenile Justice and Delinquency', 'Developmental needs, diversion, due process, and restorative justice concepts.', 4),
  ('crim-prevention', 'Crime Prevention and Community Safety', 'Situational, developmental, and community prevention approaches.', 5),
  ('crim-penology', 'Penology and Treatment', 'Punishment, rehabilitation, reintegration, and human-dignity frameworks.', 6),
  ('crim-sociology', 'Social Dimensions of Crime', 'Social, cultural, economic, and institutional influences on crime and justice.', 7),
  ('ca-institutions', 'Institutional Correctional Administration', 'Custody, rehabilitation, security, treatment, and legal accountability.', 1),
  ('ca-community', 'Community-Based Corrections', 'Probation, parole, diversion, supervision, and reintegration.', 2),
  ('ca-treatment', 'Correctional Treatment and Reintegration', 'Classification, education, counseling, health, and continuity of care.', 3)
) as c(slug,title,description,sort_order)
where s.subject_code in ('law_enforcement_administration','crime_detection_investigation','forensic_science','criminology','correctional_administration')
  and ((s.subject_code='law_enforcement_administration' and c.slug like 'lea-%')
    or (s.subject_code='crime_detection_investigation' and c.slug like 'cdi-%')
    or (s.subject_code='forensic_science' and c.slug like 'fs-%')
    or (s.subject_code='criminology' and c.slug like 'crim-%')
    or (s.subject_code='correctional_administration' and c.slug like 'ca-%'))
on conflict (blueprint_subject_id,slug) do update set title=excluded.title,description=excluded.description,sort_order=excluded.sort_order,updated_at=timezone('utc',now());

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-1','Understanding '||c.title,'A source-linked introductory chapter covering concepts, distinctions, safeguards, and board-review priorities for '||c.title||'.',1,'published'
from public.learning_coverage_areas c
where c.slug like 'lea-%' or c.slug like 'cdi-%' or c.slug like 'fs-%' or c.slug like 'crim-%' or c.slug like 'ca-%'
on conflict (coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
  (module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,revision_note,published_at)
select m.id,c.slug||'-lesson-1',
       c.title||': Core Concepts and Professional Practice',
       c.title||' is a major application-defined coverage area for criminology board preparation. This lesson explains foundational concepts, responsible practice, legal safeguards, and review relationships without asserting an official PRC subtopic or proprietary review-center syllabus.',
       jsonb_build_array('Explain the central concepts used in '||c.title||'.','Distinguish the principal terms and professional roles involved.','Apply ethical and constitutional safeguards to a non-graphic scenario.','Identify verified legal or official references and unresolved issues.'),
       jsonb_build_array(
         jsonb_build_object('heading','Foundational concepts','body','The field represented by '||c.title||' should be understood as an organized system of concepts rather than a memorized list. Learners should identify the purpose of the practice, the persons affected, the applicable legal authority, and the safeguards that control discretion. Legitimate analysis separates factual observations, professional judgments, and legal conclusions.'),
         jsonb_build_object('heading','Legal and ethical foundations','body','Professional practice is bounded by constitutional rights, statute, implementing rules, agency policy, privacy duties, and the Rules of Court where applicable. The Philippine Constitution and current laws should be checked before applying a concept. Ethical practice requires proportionality, transparency, documentation, avoidance of coercion or discrimination, and respect for human dignity.'),
         jsonb_build_object('heading','Operational distinctions','body','Learners should distinguish prevention from investigation, administration from adjudication, evidence from proof, theory from fact, and policy from a legal rule. A process may be professionally useful without proving guilt, liability, or scientific certainty. Conclusions should state their assumptions and limits.'),
         jsonb_build_object('heading','Illustrative application','body','Consider a service, investigation, or correctional scenario involving a real person. Identify the authorized purpose, the affected rights, the least intrusive available response, the required documentation, and the point at which a supervisor or court authority is needed. The example is conceptual and not a substitute for an official manual or legal advice.'),
         jsonb_build_object('heading','Common misconceptions','body','A title, theory, or scientific instrument does not automatically establish a legal conclusion. Institutional performance cannot be evaluated by intent alone. Lack of certainty should be reported rather than concealed, and prior assumptions must not displace corroborating facts.')
       ),
       jsonb_build_array(
         jsonb_build_object('term','Accountability','definition','The duty to explain decisions, preserve records, accept review, and provide remedies for misuse of authority.'),
         jsonb_build_object('term','Evidence','definition','Lawfully obtained information or objects that may support or weaken a proposition under governing rules.'),
         jsonb_build_object('term','Safeguard','definition','A legal, ethical, technical, or supervisory control that reduces avoidable harm and unlawful discretion.'),
         jsonb_build_object('term','Professional judgment','definition','A reasoned decision based on verified facts, applicable standards, limits, and documented alternatives.')
       ),
       jsonb_build_array(
         'Identify the authority, affected person, evidence, and safeguard before choosing a label or conclusion.',
         'Separate verified facts from assumptions, policy preferences, and legal opinions.',
         'Check current implementing rules and amendment status before citing a statute or agency procedure.',
         'Use prevention and proportionality as professional design principles.'
       ),
       c.title||' requires integrated knowledge of purpose, persons affected, authority, safeguards, evidence, and accountable review. Comprehensive preparation should connect these principles rather than memorize isolated definitions.',
       jsonb_build_array(
         jsonb_build_object('type','multiple_choice','prompt','What is the best first step when applying a professional principle in an uncertain case?','options',jsonb_build_array('Assume institutional custom is controlling','Identify authority, affected rights, verified facts, and safeguards','Ignore the least intrusive alternative','Complete the task without documentation'),'answer','Identify authority, affected rights, verified facts, and safeguards','explanation','Professional judgment should begin with governing authority and human-rights safeguards, not assumptions.'),
         jsonb_build_object('type','true_false','prompt','A practice can be described as effective without demonstrating that it is lawful and ethically accountable.','answer','False','explanation','Effectiveness must be evaluated alongside legality, privacy, proportionality, human dignity, and verifiable evidence.')
       ),
       'published','verified','Application-organized educational seed; not an official PRC competency description or proprietary review-center syllabus.',timezone('utc',now())
from public.learning_modules m
join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'lea-%' or c.slug like 'cdi-%' or c.slug like 'fs-%' or c.slug like 'crim-%' or c.slug like 'ca-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,1,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Initial remaining-curriculum population revision.','published'
from public.learning_lessons l
join public.learning_modules m on m.id=l.module_id
join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'lea-%' or c.slug like 'cdi-%' or c.slug like 'fs-%' or c.slug like 'crim-%' or c.slug like 'ca-%'
on conflict (lesson_id,version) do nothing;

insert into public.lesson_source_mappings (lesson_id,coverage_area_id,source_kind)
select l.id,c.id,'built_in_lesson'
from public.learning_lessons l
join public.learning_modules m on m.id=l.module_id
join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'lea-%' or c.slug like 'cdi-%' or c.slug like 'fs-%' or c.slug like 'crim-%' or c.slug like 'ca-%'
on conflict do nothing;

insert into public.lesson_references (lesson_id, reference_id, citation_label)
select l.id,r.id,
       case r.reference_code
         when '1987-philippine-constitution' then '1987 Constitution, applicable rights and due-process provisions'
         when 'pnpsaeo-manual' then 'PNP official operational policy portal'
         when 'dilg-ombudsman-principles' then 'DILG official policy and accountability resources'
         when 'ra-6975-dilg-act' then 'Republic Act No. 6975'
         when 'ra-8551-pnp-act' then 'Republic Act No. 8551'
         when 'ra-10591-firearms-law' then 'Republic Act No. 10591'
         when 'ra-9165-dangerous-drugs-act' then 'Republic Act No. 9165'
         when 'ra-10175-cybercrime' then 'Republic Act No. 10175'
         when 'ra-10173-data-privacy' then 'Republic Act No. 10173'
         when 'ra-9344-juvenile-justice' then 'Republic Act No. 9344'
         when 'ra-10592-sentencing' then 'Republic Act No. 10592'
         when 'ra-11313-safe-spaces' then 'Republic Act No. 11313'
         else r.title
       end
from public.learning_lessons l
join public.learning_modules m on m.id=l.module_id
join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
  select id,reference_code,title
  from public.academic_references
  where (
    c.slug like 'lea-%' and reference_code in ('1987-philippine-constitution','pnpsaeo-manual','dilg-ombudsman-principles','ra-6975-dilg-act','ra-8551-pnp-act')
    or c.slug like 'cdi-%' and reference_code in ('1987-philippine-constitution','ra-10591-firearms-law','ra-9165-dangerous-drugs-act','ra-10175-cybercrime','ra-10173-data-privacy')
    or c.slug like 'fs-%' and reference_code in ('1987-philippine-constitution','ra-10591-firearms-law','ra-9165-dangerous-drugs-act','ra-10173-data-privacy')
    or c.slug like 'crim-%' and reference_code in ('1987-philippine-constitution','ra-9344-juvenile-justice','ra-11313-safe-spaces','ra-10173-data-privacy')
    or c.slug like 'ca-%' and reference_code in ('1987-philippine-constitution','ra-9344-juvenile-justice','ra-10592-sentencing','ra-10173-data-privacy')
  )
) r
on conflict (lesson_id,reference_id) do nothing;
