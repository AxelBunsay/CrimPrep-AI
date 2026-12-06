alter table public.exam_source_references
  add column if not exists document_page_reference text;

update public.exam_source_references
set issuing_authority='Professional Regulatory Board of Criminology',
    resolution_number='Resolution No. 02, s. 2024',
    published_on=coalesce(published_on,'2024-04-16'::date),
    effective_on='2024-04-16',
    amendment_relationship='Enhanced TOS base resolution',
    document_page_reference='Official TOS annexes and subject-specific documents',
    verification_status='verified',
    verification_note='Resolution No. 02 s. 2024 is evidenced by the six official subject-annex PDFs linked from the PRC Criminology professional page.',
    verified_at=timezone('utc',now())
where reference_code='prc-resolution-02-2024';

update public.exam_source_references
set issuing_authority='Professional Regulatory Board of Criminology',
    resolution_number='Resolution No. 06, s. 2025',
    published_on='2025-06-26',
    effective_on=null,
    amendment_relationship='Amends Resolution No. 02 s. 2024 specifically for Professional Conduct and Ethical Standards in Criminology',
    document_page_reference='Official amendment PDF, including Annex A',
    verification_status='verified',
    verification_note='The linked official PDF states Resolution 06 amends Resolution 02 and applies to the August 2025 LEC and subsequent schedules. Its precise publication date is not stated; effectiveness remains date-qualified.',
    verified_at=timezone('utc',now())
where reference_code='prc-resolution-06-2025';

update public.exam_source_references
set issuing_authority='Professional Regulation Commission',
    resolution_number='Resolution No. 07, s. 2025',
    published_on='2025-07-18',
    effective_on='2025-08-01',
    amendment_relationship='Schedule and subject-time amendment following Resolution No. 02 s. 2024',
    document_page_reference='Official Resolution 07 PDF: subject weights and day/period schedule',
    verification_status='verified',
    verification_note='The official extracted PDF identifies Resolution 07, the six subject weights, adjusted periods, and application to the August 2025 examination and subsequent schedules.',
    verified_at=timezone('utc',now())
where reference_code='prc-resolution-07-2025-linked';

insert into public.exam_source_references (
  reference_code,title,source_type,source_url,published_on,verification_status,
  verification_note,verified_at,issuing_authority,resolution_number,effective_on,
  amendment_relationship,document_page_reference
) values
  (
    'prc-tos-2024-clj',
    'Board of Criminology TOS - Criminal Law and Jurisprudence',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CLJ.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-tos-2024-cdi',
    'Board of Criminology TOS - Crime Detection and Investigation',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CDI.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-tos-2024-forensic',
    'Board of Criminology TOS - Forensic Science',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Forensic%20Science.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-tos-2024-criminology',
    'Board of Criminology TOS - Criminology',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Criminology.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex, later amended by Resolution 06 s. 2025',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-tos-2024-lea',
    'Board of Criminology TOS - Law Enforcement Administration',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-tos-2024-cad',
    'Board of Criminology TOS - Correctional Administration',
    'official_publication',
    'https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Corad_0.pdf',
    '2024-01-22','verified',
    'Official subject-annex TOS downloaded from the PRC Criminology professional page and text-extracted.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 02, s. 2024','2024-04-16',
    'Base TOS annex',
    'Subject header and numbered topics/competencies'
  ),
  (
    'prc-resolution-06-2025-criminology-amendment',
    'Resolution No. 06 s. 2025 - Professional Conduct and Ethical Standards amendment',
    'board_resolution',
    'https://www.prc.gov.ph/sites/default/files/2025-06 published Amendments To Board Resolution No. 02 (S. 2024) in the Subject Area of Criminology.pdf',
    '2025-06-26','verified',
    'Official amendment PDF was downloaded, text-extracted, and states application to August 2025 and subsequent examinations.',
    timezone('utc',now()),'Professional Regulatory Board of Criminology','Resolution No. 06, s. 2025',null,
    'Amends Resolution 02 s. 2024 in Criminology professional conduct',
    'Annex A, Professional Conduct and Ethical Standards'
  ),
  (
    'prc-resolution-07-2025',
    'Resolution No. 07 s. 2025 - Adjustments in LEC subject schedule',
    'board_resolution',
    'https://www.prc.gov.ph/sites/default/files/2025-07%20Adjustments%20in%20the%20Schedule%20of%20the%20Criminology.pdf',
    '2025-07-18','verified',
    'Official Resolution 07 PDF was downloaded and text-extracted. It confirms subject weights and adjusted periods for August 2025 and subsequent schedules.',
    timezone('utc',now()),'Professional Regulation Commission','Resolution No. 07, s. 2025','2025-08-01',
    'Schedule/period amendment following Resolution 02 s. 2024',
    'Subject weight and day/period schedule'
  )
on conflict (reference_code) do update set
  title=excluded.title,
  source_url=excluded.source_url,
  published_on=excluded.published_on,
  verification_status=excluded.verification_status,
  verification_note=excluded.verification_note,
  verified_at=excluded.verified_at,
  issuing_authority=excluded.issuing_authority,
  resolution_number=excluded.resolution_number,
  effective_on=excluded.effective_on,
  amendment_relationship=excluded.amendment_relationship,
  document_page_reference=excluded.document_page_reference;

with active as (
  select id from public.exam_blueprints where blueprint_code='PRC_LEC' and status='active' order by version desc limit 1
)
insert into public.exam_blueprint_source_references (blueprint_id,source_reference_id)
select active.id,r.id
from active
join public.exam_source_references r
  on r.reference_code in (
    'prc-tos-2024-clj','prc-tos-2024-cdi','prc-tos-2024-forensic',
    'prc-tos-2024-criminology','prc-tos-2024-lea','prc-tos-2024-cad',
    'prc-resolution-06-2025-criminology-amendment','prc-resolution-07-2025',
    'ra-11131-2018'
  )
on conflict do nothing;

with official_topics(subject_code,topic_order,title) as (
  values
    ('criminal_law_jurisprudence',1,'Introduction to the Criminal Justice System'),
    ('criminal_law_jurisprudence',2,'Human Rights Education'),
    ('criminal_law_jurisprudence',3,'Criminal Law (Book 1)'),
    ('criminal_law_jurisprudence',4,'Criminal Law (Book 2)'),
    ('criminal_law_jurisprudence',5,'Criminal Evidence'),
    ('criminal_law_jurisprudence',6,'Criminal Procedure and Court Testimony'),
    ('crime_detection_investigation',1,'Fundamentals of Criminal Investigation and Intelligence'),
    ('crime_detection_investigation',2,'Specialized Crime Investigation 1 with Legal Medicine'),
    ('crime_detection_investigation',3,'Specialized Crime Investigation 2 with Interview and Interrogation'),
    ('crime_detection_investigation',4,'Traffic Management and Accident Investigation with Driving'),
    ('crime_detection_investigation',5,'Fire Protection and Arson Investigation'),
    ('crime_detection_investigation',6,'Vice and Drug Education and Control'),
    ('crime_detection_investigation',7,'Technical Writing 1 and 2'),
    ('crime_detection_investigation',8,'Introduction to Cybercrime and Environmental Laws'),
    ('criminology',1,'Introduction to Criminology'),
    ('criminology',2,'Theories of Crime Causation'),
    ('criminology',3,'Human Behavior and Victimology'),
    ('criminology',4,'Professional Conduct and Ethical Standards'),
    ('criminology',5,'Juvenile Delinquency and Juvenile Justice'),
    ('criminology',6,'Dispute Resolution and Crisis/Incident Management'),
    ('criminology',7,'Criminological Research 1 and 2'),
    ('law_enforcement_administration',1,'Law Enforcement Organization and Administration'),
    ('law_enforcement_administration',2,'Comparative Models in Policing'),
    ('law_enforcement_administration',3,'Introduction to Industrial Security Concepts'),
    ('law_enforcement_administration',4,'Law Enforcement Operations and Planning with Crime Mapping'),
    ('law_enforcement_administration',5,'Character Formation 1 - Nationalism and Patriotism'),
    ('law_enforcement_administration',6,'Character Formation 2 - Leadership, Decision Making, Management and Administration'),
    ('forensic_science',1,'Personal Identification Techniques'),
    ('forensic_science',2,'Forensic Photography'),
    ('forensic_science',3,'Forensic Chemistry and Toxicology'),
    ('forensic_science',4,'Questioned Documents Examination'),
    ('forensic_science',5,'Lie Detection Techniques'),
    ('forensic_science',6,'Forensic Ballistics'),
    ('forensic_science',7,'Forensic Report Writing and Laboratory Safety'),
    ('correctional_administration',1,'Institutional Correction'),
    ('correctional_administration',2,'Non-Institutional Correction'),
    ('correctional_administration',3,'Therapeutic Modalities')
)
insert into public.exam_competencies (
  blueprint_subject_id,coverage_area_id,competency_code,title,description,
  verification_status,competency_type,evidence_strength,sort_order
)
select s.id,c.id,
  'OFFICIAL-'||upper(replace(t.subject_code,'_','-'))||'-'||lpad(t.topic_order::text,2,'0'),
  t.title,
  'Official top-level topic in the Board of Criminology Resolution No. 02 s. 2024 TOS, as reconciled to the existing coverage area.',
  'unverified','suggested','insufficient',t.topic_order
from official_topics t
join public.exam_blueprint_subjects s
  on s.subject_code=t.subject_code
join public.exam_blueprints b
  on b.id=s.blueprint_id and b.blueprint_code='PRC_LEC' and b.status='active'
join public.learning_coverage_areas c
  on c.blueprint_subject_id=s.id and c.sort_order=t.topic_order
on conflict (blueprint_subject_id,competency_code) do update set
  coverage_area_id=excluded.coverage_area_id,
  title=excluded.title,
  description=excluded.description,
  verification_status='unverified',
  competency_type='suggested',
  evidence_strength='insufficient',
  sort_order=excluded.sort_order;

insert into public.exam_competency_source_references (competency_id,source_reference_id)
select c.id,r.id
from public.exam_competencies c
join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
join public.exam_source_references r
  on r.reference_code=case s.subject_code
    when 'criminal_law_jurisprudence' then 'prc-tos-2024-clj'
    when 'crime_detection_investigation' then 'prc-tos-2024-cdi'
    when 'criminology' then 'prc-tos-2024-criminology'
    when 'law_enforcement_administration' then 'prc-tos-2024-lea'
    when 'forensic_science' then 'prc-tos-2024-forensic'
    when 'correctional_administration' then 'prc-tos-2024-cad'
  end
where c.competency_code like 'OFFICIAL-%'
on conflict do nothing;

insert into public.exam_competency_source_references (competency_id,source_reference_id)
select c.id,r.id
from public.exam_competencies c
join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
join public.exam_source_references r
  on r.reference_code='prc-resolution-06-2025-criminology-amendment'
where c.competency_code like 'OFFICIAL-%'
  and s.subject_code='criminology'
  and c.competency_code='OFFICIAL-CRIMINOLOGY-04'
on conflict do nothing;

insert into public.competency_lesson_mappings (
  competency_id,lesson_id,revision_id,mapping_status,evidence_basis,confidence
)
select c.id,l.id,lr.id,'verified_official',
  'Reconciled from the exact official top-level TOS topic to the existing application coverage area',
  'not_scored'
from public.exam_competencies c
join public.learning_coverage_areas coverage on coverage.id=c.coverage_area_id
join public.learning_modules m on m.coverage_area_id=coverage.id
join public.learning_lessons l on l.module_id=m.id
left join lateral (
  select lr.id
  from public.lesson_revisions lr
  where lr.lesson_id=l.id and lr.revision_status='published'
  order by lr.version desc limit 1
) lr on true
where c.competency_code like 'OFFICIAL-%'
  and l.status='published'
  and l.verification_status='verified'
on conflict (competency_id,lesson_id) do update set
  revision_id=excluded.revision_id,
  mapping_status='verified_official',
  evidence_basis=excluded.evidence_basis,
  confidence='not_scored';

insert into public.exam_competency_source_references (competency_id,source_reference_id)
select c.id,r.id
from public.exam_competencies c
join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
join public.exam_source_references r
  on r.reference_code='prc-resolution-07-2025'
where c.competency_code like 'OFFICIAL-%'
on conflict do nothing;

insert into public.exam_competency_source_references (competency_id,source_reference_id)
select c.id,r.id
from public.exam_competencies c
join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
join public.exam_source_references r
  on r.reference_code='ra-11131-2018'
where c.competency_code like 'OFFICIAL-%'
on conflict do nothing;

update public.exam_competencies c
set verification_status='verified',
    competency_type='verified_official',
    evidence_strength='verified_source'
where c.competency_code like 'OFFICIAL-%'
  and exists (
    select 1
    from public.exam_competency_source_references link
    join public.exam_source_references r on r.id=link.source_reference_id
    where link.competency_id=c.id
      and r.verification_status='verified'
  );
