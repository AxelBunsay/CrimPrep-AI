alter table public.exam_source_references
  add column if not exists issuing_authority text,
  add column if not exists resolution_number text,
  add column if not exists effective_on date,
  add column if not exists supersedes_reference_id uuid references public.exam_source_references(id) on delete set null,
  add column if not exists amendment_relationship text;

alter table public.exam_competencies
  add column if not exists coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  add column if not exists competency_type text not null default 'application_defined'
    check (competency_type in ('verified_official','application_defined','suggested','unmapped')),
  add column if not exists evidence_strength text not null default 'insufficient'
    check (evidence_strength in ('insufficient','application_mapping','verified_source','expert_verified')),
  add column if not exists sort_order smallint not null default 1 check (sort_order > 0);

alter table public.assessment_attempt_questions
  add column if not exists coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  add column if not exists blueprint_id uuid references public.exam_blueprints(id) on delete restrict,
  add column if not exists blueprint_version integer,
  add column if not exists mapping_verification_status text not null default 'unmapped'
    check (mapping_verification_status in ('verified_official','application_defined','suggested','unmapped')),
  add column if not exists source_mapping_snapshot jsonb not null default '{}'::jsonb;

create table if not exists public.competency_lesson_mappings (
  id uuid primary key default gen_random_uuid(),
  competency_id uuid not null references public.exam_competencies(id) on delete cascade,
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  revision_id uuid references public.lesson_revisions(id) on delete set null,
  mapping_status text not null default 'suggested'
    check (mapping_status in ('verified_official','application_defined','suggested','rejected')),
  evidence_basis text not null default 'Keyword and curriculum metadata suggestion',
  confidence text not null default 'not_scored'
    check (confidence in ('not_scored','low','medium','high')),
  created_at timestamptz not null default timezone('utc',now()),
  unique (competency_id, lesson_id)
);

create table if not exists public.competency_smart_note_mappings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  note_id uuid not null references public.smart_notes(id) on delete cascade,
  revision_id uuid references public.smart_note_revisions(id) on delete set null,
  mapping_status text not null default 'suggested'
    check (mapping_status in ('application_defined','suggested','manual','rejected')),
  evidence_basis text not null default 'Recognized text and curriculum metadata suggestion',
  confidence text not null default 'not_scored'
    check (confidence in ('not_scored','low','medium','high')),
  created_at timestamptz not null default timezone('utc',now()),
  unique (owner_id,competency_id,note_id,revision_id)
);

create table if not exists public.review_session_competency_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  competency_id uuid not null references public.exam_competencies(id) on delete restrict,
  mapping_status text not null default 'suggested'
    check (mapping_status in ('verified_official','application_defined','suggested','unmapped')),
  source_snapshot jsonb not null,
  created_at timestamptz not null default timezone('utc',now()),
  unique(owner_id,review_session_id,competency_id)
);

create table if not exists public.competency_attempt_evidence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  attempt_question_id uuid not null,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  blueprint_id uuid references public.exam_blueprints(id) on delete restrict,
  blueprint_version integer,
  attempted boolean not null,
  correct boolean,
  answered boolean not null,
  scored_at timestamptz not null default timezone('utc',now()),
  source_mapping_status text not null default 'unmapped'
    check (source_mapping_status in ('verified_official','application_defined','suggested','unmapped')),
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id) on delete cascade,
  foreign key (attempt_question_id, attempt_id, owner_id)
    references public.assessment_attempt_questions(id, attempt_id, owner_id) on delete cascade,
  unique(owner_id,attempt_question_id,competency_id)
);

alter table public.competency_lesson_mappings enable row level security;
alter table public.competency_smart_note_mappings enable row level security;
alter table public.review_session_competency_sources enable row level security;
alter table public.competency_attempt_evidence enable row level security;

revoke all on table public.competency_lesson_mappings,public.competency_smart_note_mappings,
  public.review_session_competency_sources,public.competency_attempt_evidence
  from public,anon;
grant select on table public.competency_lesson_mappings to authenticated;
grant select,insert,update,delete on table
  public.competency_smart_note_mappings,public.review_session_competency_sources
  to authenticated;
grant select on table public.competency_attempt_evidence to authenticated;
grant select on table public.competency_lesson_mappings to service_role;
grant select,insert,update,delete on table
  public.competency_smart_note_mappings,public.review_session_competency_sources,
  public.competency_attempt_evidence
  to service_role;

drop policy if exists "published competency lesson mappings readable" on public.competency_lesson_mappings;
drop policy if exists "owner competency note mappings" on public.competency_smart_note_mappings;
drop policy if exists "owner review competency sources" on public.review_session_competency_sources;
drop policy if exists "owner competency evidence read" on public.competency_attempt_evidence;
drop policy if exists "application competencies readable" on public.exam_competencies;

create policy "published competency lesson mappings readable"
  on public.competency_lesson_mappings for select to authenticated
  using (exists (
    select 1 from public.learning_lessons l
    where l.id=competency_lesson_mappings.lesson_id
      and l.status='published' and l.verification_status='verified'
  ));
create policy "owner competency note mappings"
  on public.competency_smart_note_mappings for all
  using ((select auth.uid())=owner_id)
  with check ((select auth.uid())=owner_id);
create policy "owner review competency sources"
  on public.review_session_competency_sources for all
  using ((select auth.uid())=owner_id)
  with check ((select auth.uid())=owner_id);
create policy "owner competency evidence read"
  on public.competency_attempt_evidence for select
  using ((select auth.uid())=owner_id);

create policy "application competencies readable"
  on public.exam_competencies for select to authenticated
  using (
    competency_type='application_defined'
    and exists (
      select 1 from public.exam_blueprint_subjects s
      join public.exam_blueprints b on b.id=s.blueprint_id
      where s.id=exam_competencies.blueprint_subject_id
        and b.status in ('active','retired')
    )
  );

update public.exam_source_references
set issuing_authority='Congress of the Philippines',
    resolution_number='Republic Act No. 11131',
    effective_on='2018-11-08',
    amendment_relationship='regulatory authority for criminology licensure and professional regulation'
where reference_code='ra-11131-2018';

insert into public.exam_source_references (
  reference_code,title,source_type,source_url,published_on,verification_status,
  verification_note,verified_at,issuing_authority,resolution_number,effective_on,amendment_relationship
) values
  (
    'ra-11131-2018',
    'Republic Act No. 11131 - Philippine Criminology Profession Act of 2018',
    'official_publication',
    'https://www.officialgazette.gov.ph/2018/11/08/republic-act-no-11131/',
    '2018-11-08','verified',
    'Primary regulatory authority for the criminology profession; detailed examination subtopics remain separately unverified.',
    timezone('utc',now()),'Congress of the Philippines','Republic Act No. 11131','2018-11-08',
    'Professional regulation authority; supersedes the regulatory basis of RA 6506'
  ),
  (
    'prc-resolution-02-2024',
    'PRC Board Resolution No. 02, series of 2024',
    'board_resolution',null,null,'unverified',
    'Official document was not provided or text-verified in this implementation.',null,
    'Professional Regulation Commission','Resolution No. 02, s. 2024',null,
    'Applicability to the active blueprint is unverified'
  ),
  (
    'prc-resolution-06-2025',
    'PRC Board Resolution No. 06, series of 2025',
    'board_resolution',null,null,'unverified',
    'Official document was not provided or text-verified in this implementation.',null,
    'Professional Regulation Commission','Resolution No. 06, s. 2025',null,
    'Applicability to the active blueprint is unverified'
  )
on conflict (reference_code) do update set
  issuing_authority=excluded.issuing_authority,
  resolution_number=excluded.resolution_number,
  effective_on=excluded.effective_on,
  amendment_relationship=excluded.amendment_relationship,
  verification_status=excluded.verification_status,
  verification_note=excluded.verification_note,
  verified_at=excluded.verified_at;

with active as (
  select id from public.exam_blueprints where blueprint_code='PRC_LEC' and status='active' order by version desc limit 1
)
insert into public.exam_blueprint_source_references (blueprint_id,source_reference_id)
select active.id,source.id
from active
join public.exam_source_references source
  on source.reference_code in ('prc-lec-advisory-2025-07-30','prc-resolution-07-2025-linked','ra-11131-2018','prc-resolution-02-2024','prc-resolution-06-2025')
on conflict do nothing;

do $$
declare
  coverage record;
  subject_record record;
  v_competency_id uuid;
begin
  for coverage in
    select c.*, s.id as subject_id
    from public.learning_coverage_areas c
    join public.exam_blueprint_subjects s on s.id=c.blueprint_subject_id
  loop
    subject_record := coverage;
    insert into public.exam_competencies (
      blueprint_subject_id,coverage_area_id,competency_code,title,description,
      verification_status,competency_type,evidence_strength,sort_order
    )
    values (
      coverage.subject_id,coverage.id,
      'APP-'||upper(replace(coalesce(coverage.slug,'coverage'),'_','-')),
      'Application learning objective: '||coverage.title,
      'Application-defined study organization only. This is not a verified official PRC competency.',
      'unverified','application_defined','application_mapping',
      coverage.sort_order
    )
    on conflict (blueprint_subject_id,competency_code) do update set
      coverage_area_id=excluded.coverage_area_id,
      title=excluded.title,
      description=excluded.description
    returning id into v_competency_id;

    insert into public.competency_lesson_mappings (
      competency_id,lesson_id,revision_id,mapping_status,evidence_basis,confidence
    )
    select v_competency_id,l.id,lr.id,'application_defined',
      'Mapped to the existing application-organized coverage area',
      'medium'
    from public.learning_lessons l
    join public.learning_modules m on m.id=l.module_id
    left join lateral (
      select lr.id from public.lesson_revisions lr
      where lr.lesson_id=l.id and lr.revision_status='published'
      order by lr.version desc limit 1
    ) lr on true
    where m.coverage_area_id=coverage.id
    on conflict (competency_id,lesson_id) do nothing;
  end loop;
end $$;

create or replace function public.snapshot_phase12_3_attempt_question()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
  mapped_competency record;
  active_blueprint record;
  mapped_lesson_ids uuid[];
begin
  select b.id,b.version into active_blueprint
  from public.exam_blueprints b
  where b.blueprint_code='PRC_LEC' and b.status='active'
  order by b.version desc limit 1;
  new.blueprint_id=active_blueprint.id;
  new.blueprint_version=active_blueprint.version;

  if new.competency_id is not null then
    select c.coverage_area_id,c.competency_type,c.verification_status
      into mapped_competency
    from public.exam_competencies c where c.id=new.competency_id;
  else
    mapped_lesson_ids := coalesce(
      array(select value::text::uuid
        from jsonb_array_elements_text(coalesce(new.question_payload->'sourceLessonIds','[]'::jsonb))),
      '{}'::uuid[]
    );
    select c.* into mapped_competency
    from public.competency_lesson_mappings clm
    join public.exam_competencies c on c.id=clm.competency_id
    where clm.lesson_id=any(mapped_lesson_ids)
    order by case clm.mapping_status
      when 'verified_official' then 1
      when 'application_defined' then 2
      else 3 end,
      clm.created_at
    limit 1;
    if mapped_competency.id is not null then
      new.competency_id=mapped_competency.id;
    end if;
  end if;

  if mapped_competency.coverage_area_id is not null then
    new.coverage_area_id=mapped_competency.coverage_area_id;
  elsif new.question_payload->>'coverageAreaId' is not null then
    new.coverage_area_id=(new.question_payload->>'coverageAreaId')::uuid;
  end if;

  if mapped_competency.verification_status='verified'
     and mapped_competency.competency_type='verified_official' then
    new.mapping_verification_status='verified_official';
  elsif mapped_competency.competency_type='application_defined' then
    new.mapping_verification_status='application_defined';
  elsif new.competency_id is not null then
    new.mapping_verification_status='suggested';
  else
    new.mapping_verification_status='unmapped';
  end if;

  new.source_mapping_snapshot=jsonb_build_object(
    'blueprint_id',new.blueprint_id,
    'blueprint_version',new.blueprint_version,
    'competency_id',new.competency_id,
    'coverage_area_id',new.coverage_area_id,
    'mapping_verification_status',new.mapping_verification_status,
    'source_type','assessment_question_snapshot'
  );
  return new;
end $$;

drop trigger if exists snapshot_phase12_3_attempt_question on public.assessment_attempt_questions;
create trigger snapshot_phase12_3_attempt_question
before insert or update of competency_id,question_payload on public.assessment_attempt_questions
for each row execute function public.snapshot_phase12_3_attempt_question();

create or replace function public.record_phase12_3_competency_evidence()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
  question record;
  competency uuid;
begin
  select q.* into question
  from public.assessment_attempt_questions q
  where q.id=new.attempt_question_id and q.attempt_id=new.attempt_id and q.owner_id=new.owner_id;
  if question.id is null then return new; end if;

  if question.competency_id is not null then
    insert into public.competency_attempt_evidence (
      owner_id,attempt_id,attempt_question_id,competency_id,coverage_area_id,
      blueprint_subject_id,blueprint_id,blueprint_version,attempted,correct,answered,
      source_mapping_status
    ) values (
      new.owner_id,new.attempt_id,new.attempt_question_id,question.competency_id,question.coverage_area_id,
      question.blueprint_subject_id,question.blueprint_id,question.blueprint_version,true,new.is_correct,new.answered,
      question.mapping_verification_status
    ) on conflict (owner_id,attempt_question_id,competency_id) do update set
      attempted=excluded.attempted,correct=excluded.correct,answered=excluded.answered,scored_at=timezone('utc',now());
  end if;

  for competency in
    select distinct clm.competency_id
    from public.competency_lesson_mappings clm
    join lateral (
      select value::text::uuid as lesson_id
      from jsonb_array_elements_text(coalesce(question.question_payload->'sourceLessonIds','[]'::jsonb))
    ) sources on sources.lesson_id=clm.lesson_id
    where (question.competency_id is null or clm.competency_id<>question.competency_id)
  loop
    insert into public.competency_attempt_evidence (
      owner_id,attempt_id,attempt_question_id,competency_id,
      coverage_area_id,blueprint_subject_id,blueprint_id,blueprint_version,
      attempted,correct,answered,source_mapping_status
    )
    select new.owner_id,new.attempt_id,new.attempt_question_id,competency,
      c.coverage_area_id,question.blueprint_subject_id,question.blueprint_id,question.blueprint_version,
      true,new.is_correct,new.answered,'application_defined'
    from public.exam_competencies c where c.id=competency
    on conflict (owner_id,attempt_question_id,competency_id) do update set
      attempted=true,correct=excluded.correct,answered=excluded.answered,scored_at=timezone('utc',now());
  end loop;
  return new;
end $$;

drop trigger if exists record_phase12_3_competency_evidence on public.assessment_objective_scores;
create trigger record_phase12_3_competency_evidence
after insert or update of answered,is_correct on public.assessment_objective_scores
for each row execute function public.record_phase12_3_competency_evidence();
