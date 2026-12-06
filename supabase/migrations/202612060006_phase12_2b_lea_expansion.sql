insert into public.academic_references
(reference_code,title,publisher,published_on,source_url,source_type,verification_status,verification_note,verified_at)
values
('ra-6975-dilg-pnp','Republic Act No. 6975','Official Gazette','1990-12-13','https://www.officialgazette.gov.ph/1990/12/13/republic-act-no-6975-s-1990/','statute','verified','Core institutional police administration reference; verify amendments and consolidated provisions.',timezone('utc',now())),
('ra-8551-pnp-reform','Republic Act No. 8551, PNP Reform and Reorganization Act','Official Gazette','1998-02-25','https://www.officialgazette.gov.ph/1998/02/25/republic-act-no-8551-s-1998/','statute','verified','Core PNP organization and reform reference; verify implementing rules and later amendments.',timezone('utc',now())),
('ra-6713-code-of-conduct','Republic Act No. 6713, Code of Conduct and Ethical Standards','Official Gazette','1989-02-20','https://www.officialgazette.gov.ph/1989/02/20/republic-act-no-6713-s-1989/','statute','verified','Official public-employee ethical standards reference.',timezone('utc',now())),
('ra-11313-safe-spaces','Republic Act No. 11313, Safe Spaces Act','Official Gazette','2019-04-17','https://www.officialgazette.gov.ph/2019/04/17/republic-act-no-11313-s-2019/','statute','verified','Prevention and public-safety reference.',timezone('utc',now())),
('1987-philippine-constitution','1987 Constitution of the Republic of the Philippines','Official Gazette','1987-02-02','https://www.officialgazette.gov.ph/constitutions/1987-constitution/','constitution','verified','Official constitutional text.',timezone('utc',now()))
on conflict(reference_code) do update set title=excluded.title,source_url=excluded.source_url,verification_status=excluded.verification_status,verification_note=excluded.verification_note,verified_at=excluded.verified_at;

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-2','Systems, Accountability, and Application','A subject-specific chapter on organizational systems, command responsibility, safeguards, and measured application.',2,'published'
from public.learning_coverage_areas c where c.slug like 'lea-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-3','Ethics, Integration, and Board Review','A subject-specific synthesis chapter linking legal authority, human rights, implementation, and examination reasoning.',3,'published'
from public.learning_coverage_areas c where c.slug like 'lea-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
(module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,c.slug||'-chapter-'||m.sort_order||'-lesson-1',v.title,v.introduction,
jsonb_build_array('Explain the governing concepts of '||c.title||'.','Distinguish command responsibility, policy, administration, and operational discretion.','Apply constitutional and ethical safeguards to a non-graphic scenario.','Use verified institutional references and identify unresolved amendments.'),
jsonb_build_array(
 jsonb_build_object('heading','Foundations','body',v.foundation),
 jsonb_build_object('heading','Legal and institutional foundations','body','RA 6975, RA 8551, RA 6713, the 1987 Constitution, and current implementing issuances define institutional authority and accountability. Statutory organization must be read with later amendments and official rules. A policy or manual cannot authorize conduct prohibited by law or the Constitution.'),
 jsonb_build_object('heading','Systems and accountability','body','Effective administration separates authority, responsibility, resources, supervision, reporting, review, and remedy. Command responsibility should not be confused with automatic liability: the material facts, knowledge, authority, opportunity to act, and response remain relevant. Records and transparent review convert policy into accountable practice.'),
 jsonb_build_object('heading','Comparison and professional judgment','body',v.comparison||' Compare the proposal with at least one alternative and test it against legality, necessity, proportionality, rights, effectiveness, cost, and measurable outcomes.'),
 jsonb_build_object('heading','Conceptual application','body','Use a non-graphic administrative scenario involving an authorized decision, affected person or community, available records, and an accountable supervisor. Identify who may decide, what safeguard applies, what record is needed, and how review occurs. Do not include operational instructions for harm or evasion.'),
 jsonb_build_object('heading','Common misconceptions','body','Efficiency is not a substitute for legality, rank does not erase individual due-process obligations, and public-safety goals do not remove constitutional safeguards. An unavailable process or pressure is not a complete defense without the relevant law and verified facts.')
),
jsonb_build_array(
 jsonb_build_object('term','Command responsibility','definition','Accountability arising from authority, knowledge, duty, and opportunity to prevent, stop, or report unlawful or unsafe conduct under governing law.'),
 jsonb_build_object('term','Span of control','definition','The organizational range a supervisor can reasonably direct, coordinate, and monitor.'),
 jsonb_build_object('term','Administrative discretion','definition','Authorized judgment within law and policy that must remain documented, non-discriminatory, and reviewable.'),
 jsonb_build_object('term','Public legitimacy','definition','Institutional acceptance based on lawful authority, fair process, consistency, transparency, and responsive review.'),
 jsonb_build_object('term','Accountability','definition','The duty to explain decisions, preserve records, accept review, and provide remedies for misuse of authority.')
),
jsonb_build_array('Identify authority and the responsible supervisor.','Distinguish policy, procedure, and binding law.','Measure effectiveness against rights and outcomes.','Record verification gaps and amendment-sensitive matters.'),
v.summary,
jsonb_build_array(
 jsonb_build_object('type','multiple_choice','prompt','What is the best foundation for police administration?','options',jsonb_build_array('Rank alone','Verified law, constitutional safeguards, policy, records, and accountable supervision','Secrecy','Efficiency regardless of rights'),'answer','Verified law, constitutional safeguards, policy, records, and accountable supervision','explanation','Administration requires authority to remain lawful and reviewable.'),
jsonb_build_object('type','true_false','prompt','Administrative discretion permits action contrary to constitutional safeguards.','answer','False','explanation','Discretion remains bounded by law and rights.'),
jsonb_build_object('type','identification','prompt','Name the statutory code covering ethical standards for Philippine public officials.','answer','Republic Act No. 6713','explanation','RA 6713 provides ethical standards and accountability principles.'),
jsonb_build_object('type','conceptual','prompt','Why should command responsibility remain fact-specific?','answer','It depends on authority, knowledge, opportunity, duty, and a reasonable response, not rank alone.','explanation','A fact-specific analysis avoids automatic or unsupported conclusions.'),
jsonb_build_object('type','multiple_response','prompt','Select three legitimate criteria for evaluating an administrative policy.','options',jsonb_build_array('Legality','Rights safeguards','Measured effectiveness','Rank of the recipient'),'answer',jsonb_build_array('Legality','Rights safeguards','Measured effectiveness'),'explanation','These criteria support lawful and evidence-informed administration.'),
jsonb_build_object('type','situational','prompt','A supervisor receives a rights-sensitive complaint. What should happen first?','answer','Preserve information, identify authority and affected rights, refer for appropriate review, and avoid retaliation or obstruction.','explanation','The response emphasizes immediate safeguards and accountable process.')
),'published','verified',2,'Phase 12.2B LEA substantive expansion.',timezone('utc',now())
from public.learning_coverage_areas c
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order>1
cross join lateral (
 select
  case c.slug
  when 'lea-administration' then 'Police Administration and Organizational Accountability'
  when 'lea-planning' then 'Police Planning, Resources, and Evaluation'
  when 'lea-personnel' then 'Personnel Standards, Wellness, and Development'
  when 'lea-community' then 'Community Relations and Legitimacy'
  when 'lea-ethics' then 'Police Ethics, Discipline, and Integrity'
  else 'Crisis Coordination and Interagency Accountability'
  end title,
  'This lesson introduces the purpose, structure, and institutional relationships of '||c.title||'. It explains who holds authority, how decisions are documented, how fairness is protected, and how performance is evaluated.' introduction,
  case c.slug
   when 'lea-administration' then 'Police administration uses hierarchy, specialization, planning, records, supervision, and review to achieve lawful organizational objectives.'
   when 'lea-planning' then 'Police planning aligns mission, risk evidence, resources, implementation, and evaluation rather than relying on assumptions or reaction.'
   when 'lea-personnel' then 'Personnel administration protects recruitment fairness, training quality, performance, wellness, discipline, privacy, and due process.'
   when 'lea-community' then 'Community relations require legitimacy, listening, transparent communication, fair access, and measurable prevention partnerships.'
   when 'lea-ethics' then 'Police ethics combine constitutional duties, statutory standards, integrity, proportionality, disclosure, and accountability.'
   else 'Crisis coordination allocates information, roles, and resources through lawful public communication and interagency review.'
  end foundation,
  'A system should be compared with alternatives using necessity, rights impact, operational feasibility, cost, evidence, and reviewability.' comparison,
  c.title||' becomes meaningful when organizational purpose is tied to lawful authority, human dignity, measurable outcomes, and accountable review.' summary
) v
where c.slug like 'lea-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B LEA subject-specific expansion.','published'
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'lea-%'
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_references (lesson_id,reference_id,citation_label)
select l.id,r.id,
 case r.reference_code
  when '1987-philippine-constitution' then '1987 Constitution, due-process and public-authority provisions'
  when 'ra-6975-dilg-pnp' then 'Republic Act No. 6975'
  when 'ra-8551-pnp-reform' then 'Republic Act No. 8551'
  when 'ra-6713-code-of-conduct' then 'Republic Act No. 6713'
  else r.title
 end
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
 select id,reference_code,title from public.academic_references
 where reference_code in ('1987-philippine-constitution','ra-6975-dilg-pnp','ra-8551-pnp-reform','ra-6713-code-of-conduct')
) r
on conflict (lesson_id,reference_id) do nothing;
