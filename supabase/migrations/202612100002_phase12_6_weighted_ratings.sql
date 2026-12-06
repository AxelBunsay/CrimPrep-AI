create table if not exists public.rating_policies (
  id uuid primary key default gen_random_uuid(),
  policy_code text not null,
  version integer not null check (version >= 1),
  title text not null,
  overall_benchmark numeric(5,2) not null check (overall_benchmark between 0 and 100),
  subject_minimum numeric(5,2) not null check (subject_minimum between 0 and 100),
  deferred_retake_minimum numeric(5,2) not null check (deferred_retake_minimum between 0 and 100),
  status text not null default 'draft' check (status in ('draft','active','retired')),
  effective_on date,
  calculation_method text not null,
  display_precision integer not null default 2 check (display_precision between 0 and 4),
  verification_status text not null default 'unverified' check (verification_status in ('verified','linked_unverified','unverified')),
  verification_note text not null,
  created_at timestamptz not null default timezone('utc',now()),
  unique(policy_code,version)
);

create table if not exists public.rating_policy_subject_weights (
  policy_id uuid not null references public.rating_policies(id) on delete cascade,
  blueprint_subject_id uuid not null references public.exam_blueprint_subjects(id) on delete restrict,
  weight_percentage numeric(5,2) not null check (weight_percentage > 0 and weight_percentage <= 100),
  sort_order smallint not null check (sort_order > 0),
  primary key(policy_id,blueprint_subject_id),
  unique(policy_id,sort_order)
);

create table if not exists public.manual_rating_simulations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  policy_id uuid not null references public.rating_policies(id) on delete restrict,
  subject_scores jsonb not null,
  overall_rating numeric(7,4),
  status text not null,
  complete boolean not null,
  subject_count integer not null check (subject_count between 0 and 6),
  calculated_at timestamptz not null default timezone('utc',now()),
  check (jsonb_typeof(subject_scores)='object'),
  check (overall_rating is null or (overall_rating >= 0 and overall_rating <= 100))
);

create table if not exists public.assessment_rating_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  policy_id uuid not null references public.rating_policies(id) on delete restrict,
  subject_evidence jsonb not null,
  overall_rating numeric(7,4),
  status text not null,
  complete boolean not null,
  subject_count integer not null check (subject_count between 0 and 6),
  calculated_at timestamptz not null default timezone('utc',now()),
  foreign key(attempt_id,owner_id) references public.assessment_attempts(id,owner_id) on delete restrict,
  check (jsonb_typeof(subject_evidence)='array'),
  check (overall_rating is null or (overall_rating >= 0 and overall_rating <= 100)),
  unique(owner_id,attempt_id,policy_id)
);

alter table public.rating_policies enable row level security;
alter table public.rating_policy_subject_weights enable row level security;
alter table public.manual_rating_simulations enable row level security;
alter table public.assessment_rating_snapshots enable row level security;

revoke all on table public.rating_policies,public.rating_policy_subject_weights,
  public.manual_rating_simulations,public.assessment_rating_snapshots
  from public,anon;
grant select on table public.rating_policies,public.rating_policy_subject_weights to authenticated;
grant select,insert,update,delete on table public.manual_rating_simulations to authenticated;
grant select on table public.assessment_rating_snapshots to authenticated;

drop policy if exists "rating policies readable" on public.rating_policies;
create policy "rating policies readable" on public.rating_policies
  for select to authenticated using (status in ('active','retired'));
drop policy if exists "rating weights readable" on public.rating_policy_subject_weights;
create policy "rating weights readable" on public.rating_policy_subject_weights
  for select to authenticated using (exists (
    select 1 from public.rating_policies p
    where p.id=rating_policy_subject_weights.policy_id and p.status in ('active','retired')
  ));
drop policy if exists "owner manual rating simulations" on public.manual_rating_simulations;
create policy "owner manual rating simulations" on public.manual_rating_simulations
  for all using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "owner assessment rating snapshots" on public.assessment_rating_snapshots;
create policy "owner assessment rating snapshots" on public.assessment_rating_snapshots
  for select using ((select auth.uid())=owner_id);

insert into public.rating_policies
  (policy_code,version,title,overall_benchmark,subject_minimum,deferred_retake_minimum,
   status,effective_on,calculation_method,display_precision,verification_status,verification_note)
values
  (
    'PH_LEC_RATING','1','Criminologist Licensure Examination application-defined weighted rating',
    75.00,60.00,80.00,'active','2025-08-01',
    'Each eligible subject percentage equals correct objective questions divided by all eligible objective questions, unanswered included; each subject percentage is multiplied by its regulatory subject weight and summed.',
    2,'verified',
    'RA 11131 Section 17 supports 75 weighted average and no subject grade below 60; 80 deferred-retake and three-or-more-subject provisions are recorded. Raw-score conversion and transmutation are unverified.'
  )
on conflict (policy_code,version) do update set
  title=excluded.title,
  overall_benchmark=excluded.overall_benchmark,
  subject_minimum=excluded.subject_minimum,
  deferred_retake_minimum=excluded.deferred_retake_minimum,
  status=excluded.status,
  effective_on=excluded.effective_on,
  calculation_method=excluded.calculation_method,
  display_precision=excluded.display_precision,
  verification_status=excluded.verification_status,
  verification_note=excluded.verification_note;

insert into public.rating_policy_subject_weights
  (policy_id,blueprint_subject_id,weight_percentage,sort_order)
select p.id,s.id,w.weight_percentage,w.sort_order
from public.rating_policies p
cross join (values
  ('criminal_law_jurisprudence',20.00::numeric,1::smallint),
  ('crime_detection_investigation',20.00::numeric,2::smallint),
  ('criminology',20.00::numeric,3::smallint),
  ('law_enforcement_administration',15.00::numeric,4::smallint),
  ('forensic_science',15.00::numeric,5::smallint),
  ('correctional_administration',10.00::numeric,6::smallint)
) w(subject_code,weight_percentage,sort_order)
join public.exam_blueprints b on b.blueprint_code='PRC_LEC' and b.status='active'
join public.exam_blueprint_subjects s on s.blueprint_id=b.id and s.subject_code=w.subject_code
where p.policy_code='PH_LEC_RATING' and p.version=1
on conflict(policy_id,blueprint_subject_id) do update set
  weight_percentage=excluded.weight_percentage,
  sort_order=excluded.sort_order;
