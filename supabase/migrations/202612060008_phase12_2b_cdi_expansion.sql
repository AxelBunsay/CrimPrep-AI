insert into public.academic_references
(reference_code,title,publisher,published_on,source_url,source_type,verification_status,verification_note,verified_at)
values
('rules-of-court-rule-126','Rules of Court, Rule 126 - Search and Seizure','Supreme Court of the Philippines',null,'https://lawphil.net/courts/rules/rules_of_criminal_procedure.html','official_rule','verified','Official court-rule reference; verify current amendments and jurisprudence.',timezone('utc',now())),
('rules-of-court-rule-128','Rules of Court, Rule 128 - Evidence','Supreme Court of the Philippines',null,'https://lawphil.net/courts/rules/rules_of_evidence.html','official_rule','verified','Official evidence rules reference; verify current amendments.',timezone('utc',now())),
('ra-10173-data-privacy','Republic Act No. 10173, Data Privacy Act','Official Gazette','2012-08-15','https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173-s-2012/','statute','verified','Digital evidence and personal-data privacy reference.',timezone('utc',now())),
('ra-10175-cybercrime','Republic Act No. 10175, Cybercrime Prevention Act','Official Gazette','2012-09-12','https://www.officialgazette.gov.ph/2012/09/12/republic-act-no-10175-s-2012/','statute','verified','Cybercrime and digital-process statutory reference; verify amendments and jurisprudence.',timezone('utc',now())),
('ra-9165-chain-custody','Republic Act No. 9165, Comprehensive Dangerous Drugs Act','Official Gazette','2002-06-07','https://www.officialgazette.gov.ph/2002/06/07/republic-act-no-9165-s-2002/','statute','verified','Dangerous-drugs evidence and custody framework; verify amendment status.',timezone('utc',now())),
('1987-philippine-constitution','1987 Constitution of the Republic of the Philippines','Official Gazette','1987-02-02','https://www.officialgazette.gov.ph/constitutions/1987-constitution/','constitution','verified','Official constitutional text.',timezone('utc',now()))
on conflict(reference_code) do update set title=excluded.title,source_url=excluded.source_url,verification_status=excluded.verification_status,verification_note=excluded.verification_note,verified_at=excluded.verified_at;

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-2','Evidence Integrity, Reasoning, and Safeguards','A subject-specific chapter on evidence integrity, lawful process, analysis, and review.',2,'published'
from public.learning_coverage_areas c where c.slug like 'cdi-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-3','Case Integration and Ethical Review','A subject-specific synthesis chapter on non-graphic investigation reasoning, limitations, and accountable reporting.',3,'published'
from public.learning_coverage_areas c where c.slug like 'cdi-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
(module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,c.slug||'-chapter-'||m.sort_order||'-lesson-1',v.title,v.introduction,
jsonb_build_array('Explain the purpose and limits of '||c.title||'.','Distinguish collection, admissibility, analysis, and proof.','Apply constitutional and procedural safeguards.','Document uncertainty and prevent unsupported conclusions.'),
jsonb_build_array(
 jsonb_build_object('heading','Foundations','body',v.foundation),
 jsonb_build_object('heading','Legal and evidentiary foundations','body','The Constitution, Rules of Court, and applicable statutes govern search, seizure, admissibility, privacy, custody, and proof. Evidence may be relevant without being admissible, and admissibility does not always prove the ultimate fact. Investigative reports must state limits and preserve alternatives.'),
 jsonb_build_object('heading','Integrity and chain of custody','body','Integrity includes authorization, preservation, documentation, secure transfer, controlled access, reproducible analysis, and disposition. Chain of custody is a traceable record, not an abstract label. Gaps should be disclosed and evaluated rather than concealed.'),
 jsonb_build_object('heading','Reasoning and reconstruction','body','Investigative reasoning compares observations, context, timing, corroboration, source reliability, and alternative explanations. Reconstruction is provisional until records and evidence support it. One clue cannot establish a person, motive, or outcome by itself.'),
 jsonb_build_object('heading','Conceptual application','body','Consider a non-graphic scenario involving lawful records or an investigative lead. Identify the purpose, authority, affected person, evidentiary category, safeguard, and alternative explanation. Do not include operational crime, evasion, weapon, or harmful-substance instructions.'),
 jsonb_build_object('heading','Common misconceptions','body','Collection is not proof, expertise is not infallible, and corroboration does not eliminate all uncertainty. A lead is not guilt, a database match is not an identity conclusion, and a custody record is not a substitute for lawful acquisition.')
),
jsonb_build_array(
 jsonb_build_object('term','Relevance','definition','A tendency of evidence or information to make a fact more or less probable under governing rules.'),
 jsonb_build_object('term','Admissibility','definition','Whether evidence may be received under constitutional and procedural rules.'),
 jsonb_build_object('term','Chain of custody','definition','A traceable record of acquisition, handling, transfer, analysis, storage, and disposition.'),
 jsonb_build_object('term','Corroboration','definition','Independent support that strengthens a proposition but does not necessarily establish certainty.'),
 jsonb_build_object('term','Hypothesis','definition','A provisional explanation that must be tested against evidence and alternatives.')
),
jsonb_build_array('Separate relevance, admissibility, and proof.','Preserve traceable custody and documentation.','Test alternatives and disclose limitations.','Avoid operational harm and unsupported identity or guilt conclusions.'),v.summary,
jsonb_build_array(
 jsonb_build_object('type','multiple_choice','prompt','Which statement is correct?','options',jsonb_build_array('Relevant evidence is always admissible','Admissibility is a legal receipt test separate from relevance and ultimate proof','Custody records prove guilt','A hypothesis is established fact'),'answer','Admissibility is a legal receipt test separate from relevance and ultimate proof','explanation','The three concepts must be analyzed separately.'),
jsonb_build_object('type','true_false','prompt','A chain-of-custody gap must always be hidden if the evidence appears useful.','answer','False','explanation','Gaps and limitations should be disclosed and evaluated.'),
jsonb_build_object('type','identification','prompt','Name the constitutional and procedural framework that limits unlawful acquisition of evidence.','answer','The Constitution and applicable Rules of Court','explanation','The exact rule depends on the stage and acquisition method.'),
jsonb_build_object('type','conceptual','prompt','Why is a single lead not sufficient for an ultimate conclusion?','answer','It may be ambiguous, uncorroborated, or compatible with alternatives.','explanation','Case reasoning requires competing explanations and support.'),
jsonb_build_object('type','multiple_response','prompt','Select three elements of evidence integrity.','options',jsonb_build_array('Lawful acquisition','Traceable handling','Reproducible analysis','Secret alteration'),'answer',jsonb_build_array('Lawful acquisition','Traceable handling','Reproducible analysis'),'explanation','Integrity depends on law, traceability, and reproducibility.'),
jsonb_build_object('type','situational','prompt','A record is incomplete but may support a lead. What should the investigator state?','answer','A limited, provisional conclusion and the missing fact or custody information required for verification.','explanation','The safe answer separates lead, evidence, and proof.')
),'published','verified',2,'Phase 12.2B CDI substantive expansion.',timezone('utc',now())
from public.learning_coverage_areas c
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order>1
cross join lateral (
 select
 case c.slug
 when 'cdi-crime-scene' then 'Crime Scene Management and Evidence Preservation'
 when 'cdi-evidence' then 'Physical Evidence and Chain of Custody'
 when 'cdi-identification' then 'Identification, Comparison, and Limits'
 when 'cdi-interviews' then 'Ethical Interviewing and Information Gathering'
 when 'cdi-case-development' then 'Case Development and Reconstruction'
 when 'cdi-special-investigations' then 'Specialized Investigations and Safeguards'
 when 'cdi-traffic' then 'Traffic and Collision Investigation'
 else 'Cybercrime Investigation and Digital Evidence' end title,
 'This lesson explains '||c.title||' through lawful process, evidence integrity, proportional review, and documented limitations.' introduction,
 case c.slug
 when 'cdi-crime-scene' then 'Scene management protects source, context, access, documentation, and evidence preservation.'
 when 'cdi-evidence' then 'Physical evidence requires recognition, lawful acquisition, controlled custody, and contextual analysis.'
 when 'cdi-identification' then 'Identification and comparison require validated methods, standards, recorded observations, and recognized uncertainty.'
 when 'cdi-interviews' then 'Information gathering requires voluntariness, fairness, clear source records, and constitutional safeguards.'
 when 'cdi-case-development' then 'Case development integrates corroboration, alternative explanations, and reliable source records.'
 when 'cdi-special-investigations' then 'Special investigations require added authorization, privacy safeguards, interagency clarity, and review.'
 when 'cdi-traffic' then 'Traffic investigation records public-safety facts, road conditions, observations, and source limitations.'
 else 'Digital investigation requires lawful authority, preservation, traceability, privacy, and jurisdiction awareness.' end foundation,
 c.title||' requires an evidence-based conclusion that discloses alternatives and avoids harmful or evasion-oriented operational detail.' summary
) v
where c.slug like 'cdi-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B CDI subject-specific expansion.','published'
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'cdi-%'
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_references (lesson_id,reference_id,citation_label)
select l.id,r.id,
 case r.reference_code
  when '1987-philippine-constitution' then '1987 Constitution, search, privacy, and due-process provisions'
  when 'rules-of-court-rule-126' then 'Rules of Court, Rule 126'
  when 'rules-of-court-rule-128' then 'Rules of Court, Rule 128'
  when 'ra-10173-data-privacy' then 'Republic Act No. 10173'
  when 'ra-10175-cybercrime' then 'Republic Act No. 10175'
  when 'ra-9165-chain-custody' then 'Republic Act No. 9165'
  else r.title
 end
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
 select id,reference_code,title from public.academic_references
 where (
  c.slug='cdi-cybercrime' and reference_code in ('1987-philippine-constitution','ra-10173-data-privacy','ra-10175-cybercrime','rules-of-court-rule-128')
  or c.slug='cdi-evidence' and reference_code in ('1987-philippine-constitution','rules-of-court-rule-126','rules-of-court-rule-128','ra-9165-chain-custody')
  or c.slug not in ('cdi-cybercrime','cdi-evidence') and reference_code in ('1987-philippine-constitution','rules-of-court-rule-126','rules-of-court-rule-128')
 )
) r
on conflict (lesson_id,reference_id) do nothing;
