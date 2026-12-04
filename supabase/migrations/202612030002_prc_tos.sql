create table if not exists public.exam_blueprints (
  id uuid primary key default gen_random_uuid(),
  blueprint_code text not null,
  version integer not null check (version >= 1),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  effective_on date,
  created_at timestamptz not null default timezone('utc', now()),
  unique (blueprint_code, version),
  unique (id, version)
);

create unique index if not exists exam_blueprints_one_active_version_idx
  on public.exam_blueprints(blueprint_code) where status = 'active';

create table if not exists public.exam_blueprint_subjects (
  id uuid primary key default gen_random_uuid(),
  blueprint_id uuid not null references public.exam_blueprints(id) on delete cascade,
  subject_code text not null,
  official_name text not null,
  weight_percentage numeric(5, 2) not null check (weight_percentage > 0 and weight_percentage <= 100),
  sort_order smallint not null check (sort_order > 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (blueprint_id, subject_code),
  unique (blueprint_id, sort_order),
  unique (id, blueprint_id)
);

create table if not exists public.exam_source_references (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  title text not null,
  source_type text not null check (source_type in ('advisory', 'board_resolution', 'official_publication')),
  source_url text,
  published_on date,
  verification_status text not null check (verification_status in ('verified', 'linked_unverified', 'unverified')),
  verification_note text not null,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  check (verification_status <> 'verified' or verified_at is not null)
);

create table if not exists public.exam_blueprint_source_references (
  blueprint_id uuid not null references public.exam_blueprints(id) on delete cascade,
  source_reference_id uuid not null references public.exam_source_references(id) on delete restrict,
  primary key (blueprint_id, source_reference_id)
);

create table if not exists public.exam_competencies (
  id uuid primary key default gen_random_uuid(),
  blueprint_subject_id uuid not null references public.exam_blueprint_subjects(id) on delete cascade,
  competency_code text not null,
  title text not null,
  description text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'verified')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (blueprint_subject_id, competency_code),
  unique (id, blueprint_subject_id)
);

create table if not exists public.exam_competency_source_references (
  competency_id uuid not null references public.exam_competencies(id) on delete cascade,
  source_reference_id uuid not null references public.exam_source_references(id) on delete restrict,
  primary key (competency_id, source_reference_id)
);

create or replace function public.assert_verified_competency_has_source()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  target_competency_id uuid;
  competency_status text;
begin
  if tg_table_name = 'exam_competencies' then
    target_competency_id := case when tg_op = 'DELETE' then old.id else new.id end;
  else
    target_competency_id := case when tg_op = 'DELETE' then old.competency_id else new.competency_id end;
  end if;

  select verification_status into competency_status
  from public.exam_competencies where id = target_competency_id;
  if competency_status = 'verified' and not exists (
    select 1
    from public.exam_competency_source_references link
    join public.exam_source_references source on source.id = link.source_reference_id
    where link.competency_id = target_competency_id and source.verification_status = 'verified'
  ) then
    raise exception 'Verified competencies require at least one verified source reference';
  end if;
  return null;
end;
$$;

create constraint trigger exam_competency_verified_source_check
after insert or update or delete on public.exam_competencies
deferrable initially deferred
for each row execute function public.assert_verified_competency_has_source();
create constraint trigger exam_competency_source_verified_check
after insert or update or delete on public.exam_competency_source_references
deferrable initially deferred
for each row execute function public.assert_verified_competency_has_source();

create or replace function public.assert_active_blueprint_weights()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  target_blueprint_ids uuid[];
  target_blueprint_id uuid;
  blueprint_status text;
  total_weight numeric(7, 2);
begin
  if tg_op = 'DELETE' then
    target_blueprint_ids := array[old.blueprint_id];
  elsif tg_op = 'UPDATE' then
    target_blueprint_ids := array[old.blueprint_id, new.blueprint_id];
  else
    target_blueprint_ids := array[new.blueprint_id];
  end if;
  foreach target_blueprint_id in array target_blueprint_ids loop
    select b.status, coalesce(sum(s.weight_percentage), 0)
      into blueprint_status, total_weight
    from public.exam_blueprints b
    left join public.exam_blueprint_subjects s on s.blueprint_id = b.id
    where b.id = target_blueprint_id
    group by b.id;
    if blueprint_status = 'active' and total_weight <> 100 then
      raise exception 'Active examination blueprint subject weights must total 100 percent';
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.assert_active_blueprint_has_weight_total()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  total_weight numeric(7, 2);
begin
  if new.status <> 'active' then return null; end if;
  select coalesce(sum(weight_percentage), 0) into total_weight
  from public.exam_blueprint_subjects where blueprint_id = new.id;
  if total_weight <> 100 then
    raise exception 'An active examination blueprint requires subject weights totaling 100 percent';
  end if;
  return null;
end;
$$;

alter table public.exam_blueprints enable row level security;
alter table public.exam_blueprint_subjects enable row level security;
alter table public.exam_source_references enable row level security;
alter table public.exam_blueprint_source_references enable row level security;
alter table public.exam_competencies enable row level security;
alter table public.exam_competency_source_references enable row level security;

create constraint trigger exam_blueprint_subjects_total_weight
after insert or update or delete on public.exam_blueprint_subjects
deferrable initially deferred
for each row execute function public.assert_active_blueprint_weights();
create constraint trigger exam_blueprint_active_weight_total
after insert or update on public.exam_blueprints
deferrable initially deferred
for each row execute function public.assert_active_blueprint_has_weight_total();

insert into public.exam_blueprints (blueprint_code, version, title, status, effective_on)
values ('PRC_LEC', 1, 'Criminologists Licensure Examination subject weights', 'draft', '2025-07-30')
on conflict (blueprint_code, version) do nothing;

with blueprint as (
  select id from public.exam_blueprints where blueprint_code = 'PRC_LEC' and version = 1
), subjects(subject_code, official_name, weight_percentage, sort_order) as (
  values
    ('criminal_law_jurisprudence', 'Criminal Law and Jurisprudence', 20.00::numeric, 1::smallint),
    ('crime_detection_investigation', 'Crime Detection and Investigation', 20.00::numeric, 2::smallint),
    ('criminology', 'Criminology', 20.00::numeric, 3::smallint),
    ('law_enforcement_administration', 'Law Enforcement Administration', 15.00::numeric, 4::smallint),
    ('forensic_science', 'Forensic Science', 15.00::numeric, 5::smallint),
    ('correctional_administration', 'Correctional Administration', 10.00::numeric, 6::smallint)
)
insert into public.exam_blueprint_subjects (blueprint_id, subject_code, official_name, weight_percentage, sort_order)
select blueprint.id, subjects.subject_code, subjects.official_name, subjects.weight_percentage, subjects.sort_order
from blueprint cross join subjects
on conflict (blueprint_id, subject_code) do nothing;

update public.exam_blueprints
set status = 'active'
where blueprint_code = 'PRC_LEC' and version = 1 and status = 'draft';

insert into public.exam_source_references (
  reference_code, title, source_type, source_url, published_on,
  verification_status, verification_note, verified_at
) values
  (
    'prc-lec-advisory-2025-07-30',
    'Adjustments in the Schedule of the Criminology and Correctional Administration Subjects in the August 2025 LEC',
    'advisory',
    'https://www.prc.gov.ph/article/adjustments-schedule-criminology-and-correctional-administration-subjects-august-2025-lec',
    '2025-07-30', 'verified',
    'Official PRC page lists all six subject names and weights and states the adjustments apply to the August 2025 and succeeding examination schedules.',
    timezone('utc', now())
  ),
  (
    'prc-resolution-07-2025-linked',
    'PRC Resolution No. 07, series of 2025 (linked from the 30 July 2025 advisory)',
    'board_resolution',
    'https://www.prc.gov.ph/sites/default/files/2025-07%20Adjustments%20in%20the%20Schedule%20of%20the%20Criminology.pdf',
    '2025-07-30', 'linked_unverified',
    'The official advisory links this document; its PDF contents were not independently text-verified for this implementation.', null
  ),
  (
    'prc-resolution-02-2024-user-cited',
    'PRC Board Resolution No. 02, series of 2024', 'board_resolution', null, null, 'unverified',
    'Reference supplied by the project request; source document and relevance to these weights remain unverified.', null
  ),
  (
    'prc-resolution-06-2025-user-cited',
    'PRC Board Resolution No. 06, series of 2025', 'board_resolution', null, null, 'unverified',
    'Reference supplied by the project request; source document and relevance to these weights remain unverified.', null
  )
on conflict (reference_code) do update
set title = excluded.title,
    source_type = excluded.source_type,
    source_url = excluded.source_url,
    published_on = excluded.published_on,
    verification_status = excluded.verification_status,
    verification_note = excluded.verification_note,
    verified_at = excluded.verified_at;

insert into public.exam_blueprint_source_references (blueprint_id, source_reference_id)
select b.id, r.id
from public.exam_blueprints b
cross join public.exam_source_references r
where b.blueprint_code = 'PRC_LEC' and b.version = 1
  and r.reference_code in (
    'prc-lec-advisory-2025-07-30', 'prc-resolution-07-2025-linked',
    'prc-resolution-02-2024-user-cited', 'prc-resolution-06-2025-user-cited'
  )
on conflict do nothing;

alter table public.review_sessions
  add column if not exists review_mode text not null default 'custom'
    check (review_mode in ('custom', 'prc_tos')),
  add column if not exists exam_blueprint_id uuid references public.exam_blueprints(id) on delete restrict;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'review_sessions_tos_blueprint_required') then
    alter table public.review_sessions add constraint review_sessions_tos_blueprint_required
      check ((review_mode = 'custom' and exam_blueprint_id is null)
          or (review_mode = 'prc_tos' and exam_blueprint_id is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'review_sessions_id_blueprint_unique') then
    alter table public.review_sessions add constraint review_sessions_id_blueprint_unique unique (id, exam_blueprint_id);
  end if;
end;
$$;

create table if not exists public.user_material_tos_mappings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  blueprint_id uuid not null references public.exam_blueprints(id) on delete restrict,
  blueprint_subject_id uuid not null,
  competency_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, material_id, blueprint_subject_id),
  foreign key (blueprint_subject_id, blueprint_id)
    references public.exam_blueprint_subjects(id, blueprint_id) on delete cascade,
  foreign key (competency_id, blueprint_subject_id)
    references public.exam_competencies(id, blueprint_subject_id) on delete restrict
);

create index if not exists user_material_tos_mappings_owner_subject_idx
  on public.user_material_tos_mappings(owner_id, blueprint_id, blueprint_subject_id);

create table if not exists public.review_session_tos_subjects (
  id uuid primary key default gen_random_uuid(),
  review_session_id uuid not null,
  blueprint_id uuid not null,
  blueprint_subject_id uuid not null,
  official_weight_percentage numeric(5, 2) not null check (official_weight_percentage > 0 and official_weight_percentage <= 100),
  allocated_objective_count integer not null default 0 check (allocated_objective_count >= 0),
  allocated_essay_count integer not null default 0 check (allocated_essay_count >= 0),
  sort_order smallint not null check (sort_order > 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (review_session_id, blueprint_subject_id),
  foreign key (review_session_id, blueprint_id)
    references public.review_sessions(id, exam_blueprint_id) on delete cascade,
  foreign key (blueprint_subject_id, blueprint_id)
    references public.exam_blueprint_subjects(id, blueprint_id) on delete restrict
);

create index if not exists review_session_tos_subjects_session_idx
  on public.review_session_tos_subjects(review_session_id, sort_order);

alter table public.generated_questions
  add column if not exists blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete restrict,
  add column if not exists competency_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'generated_questions_competency_subject_fkey') then
    alter table public.generated_questions add constraint generated_questions_competency_subject_fkey
      foreign key (competency_id, blueprint_subject_id)
      references public.exam_competencies(id, blueprint_subject_id) on delete restrict;
  end if;
end;
$$;

create index if not exists generated_questions_blueprint_subject_idx
  on public.generated_questions(review_session_id, blueprint_subject_id);

alter table public.user_material_tos_mappings enable row level security;
alter table public.review_session_tos_subjects enable row level security;

revoke all on table public.exam_blueprints, public.exam_blueprint_subjects,
  public.exam_source_references, public.exam_blueprint_source_references,
  public.exam_competencies, public.exam_competency_source_references
  from public, anon, authenticated, service_role;
grant select on table public.exam_blueprints, public.exam_blueprint_subjects,
  public.exam_source_references, public.exam_blueprint_source_references,
  public.exam_competencies, public.exam_competency_source_references
  to authenticated, service_role;

drop policy if exists "published exam blueprints are readable" on public.exam_blueprints;
create policy "published exam blueprints are readable"
  on public.exam_blueprints for select to authenticated using (status in ('active', 'retired'));
drop policy if exists "published blueprint subjects are readable" on public.exam_blueprint_subjects;
create policy "published blueprint subjects are readable"
  on public.exam_blueprint_subjects for select to authenticated
  using (exists (select 1 from public.exam_blueprints b where b.id = blueprint_id and b.status in ('active', 'retired')));
drop policy if exists "published blueprint sources are readable" on public.exam_blueprint_source_references;
create policy "published blueprint sources are readable"
  on public.exam_blueprint_source_references for select to authenticated
  using (exists (select 1 from public.exam_blueprints b where b.id = blueprint_id and b.status in ('active', 'retired')));
drop policy if exists "published sources linked to a blueprint are readable" on public.exam_source_references;
create policy "published sources linked to a blueprint are readable"
  on public.exam_source_references for select to authenticated
  using (exists (
    select 1 from public.exam_blueprint_source_references link
    join public.exam_blueprints b on b.id = link.blueprint_id
    where link.source_reference_id = exam_source_references.id and b.status in ('active', 'retired')
  ));
drop policy if exists "verified competencies are readable" on public.exam_competencies;
create policy "verified competencies are readable"
  on public.exam_competencies for select to authenticated
  using (verification_status = 'verified' and exists (
    select 1 from public.exam_blueprint_subjects s
    join public.exam_blueprints b on b.id = s.blueprint_id
    where s.id = blueprint_subject_id and b.status in ('active', 'retired')
  ));
drop policy if exists "verified competency sources are readable" on public.exam_competency_source_references;
create policy "verified competency sources are readable"
  on public.exam_competency_source_references for select to authenticated
  using (exists (select 1 from public.exam_competencies c where c.id = competency_id and c.verification_status = 'verified'));

revoke all on table public.user_material_tos_mappings, public.review_session_tos_subjects from public, anon;
revoke all on table public.review_session_tos_subjects from authenticated;
grant select, insert, update, delete on table public.user_material_tos_mappings to authenticated;
grant select, insert, update, delete on table public.user_material_tos_mappings to service_role;
grant select on table public.review_session_tos_subjects to authenticated;
grant select, insert, update, delete on table public.review_session_tos_subjects to service_role;

drop policy if exists "owners manage their material TOS mappings" on public.user_material_tos_mappings;
create policy "owners manage their material TOS mappings"
  on public.user_material_tos_mappings for all to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
  )
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
    and exists (select 1 from public.exam_blueprints b where b.id = blueprint_id and b.status = 'active')
    and (competency_id is null or exists (
      select 1 from public.exam_competencies c
      where c.id = competency_id
        and c.blueprint_subject_id = user_material_tos_mappings.blueprint_subject_id
        and c.verification_status = 'verified'
    ))
  );

drop policy if exists "owners manage allocations on their review sessions" on public.review_session_tos_subjects;
drop policy if exists "owners read allocations on their review sessions" on public.review_session_tos_subjects;
create policy "owners read allocations on their review sessions"
  on public.review_session_tos_subjects for select to authenticated
  using (exists (
    select 1 from public.review_sessions r
    where r.id = review_session_id and r.owner_id = (select auth.uid()) and r.review_mode = 'prc_tos'
  ));

create or replace function public.assign_tos_generated_question_reference()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  session_mode text;
  selected_subject_id uuid;
  mapped_competencies uuid[];
begin
  select r.review_mode into session_mode
  from public.review_sessions r
  where r.id = new.review_session_id and r.owner_id = new.owner_id;
  if session_mode is distinct from 'prc_tos' then return new; end if;

  select allocation.blueprint_subject_id into selected_subject_id
  from public.review_session_tos_subjects allocation
  join public.exam_blueprint_subjects subject_area on subject_area.id = allocation.blueprint_subject_id
  where allocation.review_session_id = new.review_session_id
    and case when new.question_type = 'essay'
      then allocation.allocated_essay_count > (
        select count(*) from public.generated_questions existing
        where existing.review_session_id = new.review_session_id
          and existing.blueprint_subject_id = allocation.blueprint_subject_id
          and existing.question_type = 'essay'
      )
      else allocation.allocated_objective_count > (
        select count(*) from public.generated_questions existing
        where existing.review_session_id = new.review_session_id
          and existing.blueprint_subject_id = allocation.blueprint_subject_id
          and existing.question_type <> 'essay'
      )
    end
  order by subject_area.sort_order
  limit 1;

  if selected_subject_id is null then
    raise exception 'No remaining TOS allocation slot exists for this generated question';
  end if;

  if exists (
    select 1 from unnest(coalesce(new.source_chunk_ids, '{}'::uuid[])) as source_ref(chunk_id)
    where not exists (
      select 1 from public.material_chunks chunk
      join public.user_material_tos_mappings mapping
        on mapping.material_id = chunk.material_id
       and mapping.owner_id = new.owner_id
       and mapping.blueprint_subject_id = selected_subject_id
      where chunk.id = source_ref.chunk_id and chunk.owner_id = new.owner_id
    )
  ) then
    raise exception 'Generated TOS question references a source outside its mapped subject area';
  end if;

  select array_agg(distinct case when competency.verification_status = 'verified' then mapping.competency_id else null end)
    into mapped_competencies
  from unnest(coalesce(new.source_chunk_ids, '{}'::uuid[])) as source_ref(chunk_id)
  join public.material_chunks chunk on chunk.id = source_ref.chunk_id
  left join public.user_material_tos_mappings mapping
    on mapping.material_id = chunk.material_id
   and mapping.owner_id = new.owner_id
   and mapping.blueprint_subject_id = selected_subject_id
  left join public.exam_competencies competency
    on competency.id = mapping.competency_id
  and competency.blueprint_subject_id = selected_subject_id;

  new.blueprint_subject_id := selected_subject_id;
  new.competency_id := null;
  if cardinality(coalesce(mapped_competencies, '{}'::uuid[])) = 1 and mapped_competencies[1] is not null then
    new.competency_id := mapped_competencies[1];
  end if;
  return new;
end;
$$;

revoke execute on function public.assert_active_blueprint_weights() from public, anon, authenticated;
revoke execute on function public.assert_active_blueprint_has_weight_total() from public, anon, authenticated;
revoke execute on function public.assign_tos_generated_question_reference() from public, anon, authenticated;
drop trigger if exists assign_tos_generated_question_reference on public.generated_questions;
create trigger assign_tos_generated_question_reference
  before insert on public.generated_questions
  for each row execute function public.assign_tos_generated_question_reference();