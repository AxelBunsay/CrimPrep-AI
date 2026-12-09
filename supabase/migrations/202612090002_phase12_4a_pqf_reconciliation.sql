alter table public.pqf_domains
  add column if not exists pqf_revision text not null default 'ra10968-baseline',
  add column if not exists applicable_from date,
  add column if not exists supersedes_revision text,
  add column if not exists governing_source_url text,
  add column if not exists governing_resolution text,
  add column if not exists document_page_reference text,
  add column if not exists reconciliation_note text;

alter table public.pqf_domains
  alter column verification_status set default 'suggested';

create table if not exists public.pqf_reference_records (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  title text not null,
  issuing_authority text,
  governing_resolution text,
  source_url text,
  published_on date,
  effective_on date,
  supersedes_reference_id uuid references public.pqf_reference_records(id) on delete set null,
  amendment_relationship text,
  document_page_reference text,
  verification_status text not null default 'unverified'
    check (verification_status in ('verified','linked_unverified','unverified')),
  verification_note text not null,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc',now())
);

insert into public.pqf_reference_records
  (reference_code,title,issuing_authority,governing_resolution,source_url,published_on,effective_on,
   amendment_relationship,document_page_reference,verification_status,verification_note,verified_at)
values
  (
    'ra-10968-pqf-act',
    'Republic Act No. 10968 - Philippine Qualifications Framework Act',
    'Congress of the Philippines',
    'Republic Act No. 10968',
    'https://lawphil.net/statutes/repacts/ra2018/ra_10968_2018.html',
    '2018-01-10','2018-01-10',
    'Baseline PQF Act',
    'RA 10968 Sections 4 and 8',
    'verified',
    'The law establishes PQF descriptors in terms of knowledge, skills and values, application, and degree of independence. It does not provide one complete verified Level 6 narrative table here.',
    timezone('utc',now())
  ),
  (
    'prc-pqf-2026-orientation',
    'PRC Strengthens Professional Standards Through Orientation on Revised PQF Domains and Level Descriptors for BES and Health Clusters',
    'Professional Regulation Commission',
    'PQF-NCC revised Level 6 to 8 descriptors and Level Alignment Matrix orientation',
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    '2026-05-21','2026-04-29',
    'Subsequent 2026 PRC orientation revision',
    'Orientation held April 29, 2026; article and current scope',
    'linked_unverified',
    'The announcement confirms revised Levels 6 to 8 and a Level Alignment Matrix, but does not publish the complete descriptor wording or a governing resolution/effective-date instrument.',
    null
  ),
  (
    'tesda-pqf-2026-overhaul',
    'TESDA 2026 PQF overhaul and revised descriptors announcement',
    'TESDA',
    'TESDA Board briefing',
    'https://tesda.gov.ph/Media/NewsDetail/20477',
    '2026-06-18',null,
    'Subsequent 2026 PQF revision announcement',
    'TESDA News Detail',
    'linked_unverified',
    'The announcement confirms a major PQF overhaul and revised level descriptors but does not reproduce governing resolution text or exact Level 6 descriptors.',
    null
  ),
  (
    'psa-psced-level-6',
    'PSA PSCED Classification Level 6',
    'Philippine Statistics Authority',
    null,
    'https://psa.gov.ph/classification/psced/level/6',
    null,null,
    'Classification reference; not the PQF authority',
    'PSCED Level 6 page',
    'linked_unverified',
    'The page was not accessible for text verification in this reconciliation.',
    null
  )
on conflict (reference_code) do update set
  title=excluded.title,
  issuing_authority=excluded.issuing_authority,
  governing_resolution=excluded.governing_resolution,
  source_url=excluded.source_url,
  published_on=excluded.published_on,
  effective_on=excluded.effective_on,
  amendment_relationship=excluded.amendment_relationship,
  document_page_reference=excluded.document_page_reference,
  verification_status=excluded.verification_status,
  verification_note=excluded.verification_note,
  verified_at=excluded.verified_at;

update public.pqf_domains
set pqf_revision='ra10968-baseline',
    applicable_from='2018-01-10',
    supersedes_revision=null,
    governing_source_url='https://lawphil.net/statutes/repacts/ra2018/ra_10968_2018.html',
    governing_resolution='Republic Act No. 10968',
    document_page_reference='RA 10968 Sections 4 and 8',
    reconciliation_note='Baseline framework. 2026 announcements are retained separately and not used to overwrite this baseline Level 6 domain summary.',
    verification_status='suggested'
where pqf_level=6;

insert into public.pqf_domains
  (domain_code,domain_name,pqf_level,source_url,verification_status,descriptor_summary,
   pqf_revision,applicable_from,supersedes_revision,governing_source_url,governing_resolution,
   document_page_reference,reconciliation_note)
values
  (
    'knowledge_skills_values_2026','Knowledge, skills and values',6,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'unverified',
    'The 2026 announcement confirms revised descriptors but exact Level 6 wording is unresolved.',
    '2026-revision-pending','2026-04-29',null,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'PQF-NCC revised descriptor framework; governing resolution not published in the announcement',
    'PRC 21 May 2026 article; orientation held 29 April 2026',
    'Do not replace the baseline RA 10968 summary until the complete official instrument is accessible.'
  ),
  (
    'application_2026','Application',6,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'unverified',
    'The 2026 announcement confirms revised descriptors but exact Level 6 wording is unresolved.',
    '2026-revision-pending','2026-04-29',null,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'PQF-NCC revised descriptor framework; governing resolution not published in the announcement',
    'PRC 21 May 2026 article; orientation held 29 April 2026',
    'Do not replace the baseline RA 10968 summary until the complete official instrument is accessible.'
  ),
  (
    'degree_of_independence_2026','Degree of independence',6,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'unverified',
    'The 2026 announcement confirms revised descriptors but exact Level 6 wording is unresolved.',
    '2026-revision-pending','2026-04-29',null,
    'https://prc.gov.ph/article/prc-strengthens-professional-standards-through-orientation-revised-pqf-domains-and-level',
    'PQF-NCC revised descriptor framework; governing resolution not published in the announcement',
    'PRC 21 May 2026 article; orientation held 29 April 2026',
    'Do not replace the baseline RA 10968 summary until the complete official instrument is accessible.'
  )
on conflict (domain_code) do update set
  domain_name=excluded.domain_name,
  pqf_level=excluded.pqf_level,
  source_url=excluded.source_url,
  verification_status=excluded.verification_status,
  descriptor_summary=excluded.descriptor_summary,
  pqf_revision=excluded.pqf_revision,
  applicable_from=excluded.applicable_from,
  supersedes_revision=excluded.supersedes_revision,
  governing_source_url=excluded.governing_source_url,
  governing_resolution=excluded.governing_resolution,
  document_page_reference=excluded.document_page_reference,
  reconciliation_note=excluded.reconciliation_note;
