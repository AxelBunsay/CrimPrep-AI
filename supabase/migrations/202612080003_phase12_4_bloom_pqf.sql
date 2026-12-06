create table if not exists public.bloom_cognitive_levels (
  id uuid primary key default gen_random_uuid(),
  level_code text not null unique,
  level_name text not null,
  level_order smallint not null check (level_order between 1 and 6),
  source_url text,
  verification_status text not null default 'verified'
    check (verification_status in ('verified','suggested','unverified')),
  description text not null,
  created_at timestamptz not null default timezone('utc',now()),
  unique(level_order)
);

insert into public.bloom_cognitive_levels
  (level_code,level_name,level_order,source_url,verification_status,description)
values
  ('remembering','Remembering',1,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Retain, recall, and recognize knowledge.'),
  ('understanding','Understanding',2,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Translate and interpret knowledge.'),
  ('applying','Applying',3,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Apply knowledge to different situations.'),
  ('analyzing','Analyzing',4,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Break down information and examine relationships.'),
  ('evaluating','Evaluating',5,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Make judgments based on evidence.'),
  ('creating','Creating',6,'https://uwaterloo.ca/centre-for-teaching-excellence/resources/teaching-tips/blooms-taxonomy-learning-activities-and-assessments','verified','Compile information to generate new solutions.')
on conflict (level_code) do update set
  level_name=excluded.level_name,
  level_order=excluded.level_order,
  source_url=excluded.source_url,
  verification_status=excluded.verification_status,
  description=excluded.description;

create table if not exists public.pqf_domains (
  id uuid primary key default gen_random_uuid(),
  domain_code text not null unique,
  domain_name text not null,
  pqf_level integer not null check (pqf_level between 1 and 8),
  source_url text,
  verification_status text not null default 'unverified'
    check (verification_status in ('verified','suggested','unverified')),
  descriptor_summary text not null,
  created_at timestamptz not null default timezone('utc',now())
);

insert into public.pqf_domains
  (domain_code,domain_name,pqf_level,source_url,verification_status,descriptor_summary)
values
  ('knowledge_skills_values','Knowledge, skills and values',6,'https://lawphil.net/statutes/repacts/ra2018/ra_10968_2018.html','suggested','RA 10968 names this as one of the PQF learning-outcome domains. A detailed official Level 6 descriptor remains to be reconciled from an accessible official PQF level table.'),
  ('application','Application',6,'https://lawphil.net/statutes/repacts/ra2018/ra_10968_2018.html','suggested','RA 10968 names application as a PQF learning-outcome domain. Detailed official Level 6 wording remains to be reconciled.'),
  ('degree_of_independence','Degree of independence',6,'https://lawphil.net/statutes/repacts/ra2018/ra_10968_2018.html','suggested','RA 10968 names degree of independence as a PQF learning-outcome domain. Detailed official Level 6 wording remains to be reconciled.')
on conflict (domain_code) do update set
  domain_name=excluded.domain_name,
  pqf_level=excluded.pqf_level,
  source_url=excluded.source_url,
  verification_status=excluded.verification_status,
  descriptor_summary=excluded.descriptor_summary;

create table if not exists public.competency_pqf_mappings (
  id uuid primary key default gen_random_uuid(),
  competency_id uuid not null references public.exam_competencies(id) on delete cascade,
  pqf_domain_id uuid not null references public.pqf_domains(id) on delete cascade,
  mapping_status text not null default 'suggested'
    check (mapping_status in ('verified_official','application_defined','suggested','rejected','unmapped')),
  evidence_basis text not null,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default timezone('utc',now()),
  unique(competency_id,pqf_domain_id,revision)
);

create table if not exists public.lesson_cognitive_mappings (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  revision_id uuid references public.lesson_revisions(id) on delete set null,
  objective_index smallint not null check (objective_index >= 1),
  objective_text text not null,
  cognitive_level_id uuid references public.bloom_cognitive_levels(id) on delete set null,
  classification_status text not null default 'suggested'
    check (classification_status in ('verified','manually_reviewed','suggested','unclassified')),
  rationale text not null,
  source text not null,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default timezone('utc',now()),
  unique(lesson_id,objective_index,revision)
);

create table if not exists public.lesson_knowledge_check_mappings (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  revision_id uuid references public.lesson_revisions(id) on delete set null,
  check_index smallint not null check (check_index >= 1),
  prompt text not null,
  question_type text,
  cognitive_level_id uuid references public.bloom_cognitive_levels(id) on delete set null,
  classification_status text not null default 'suggested'
    check (classification_status in ('verified','manually_reviewed','suggested','unclassified')),
  rationale text not null,
  source text not null,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default timezone('utc',now()),
  unique(lesson_id,check_index,revision)
);

alter table public.generated_questions
  add column if not exists bloom_level_id uuid references public.bloom_cognitive_levels(id) on delete set null,
  add column if not exists bloom_mapping_status text not null default 'unclassified'
    check (bloom_mapping_status in ('verified','manually_reviewed','suggested','unclassified')),
  add column if not exists bloom_source_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists pqf_domain_snapshot jsonb not null default '[]'::jsonb;

alter table public.assessment_attempt_questions
  add column if not exists bloom_level_id uuid references public.bloom_cognitive_levels(id) on delete set null,
  add column if not exists bloom_mapping_status text not null default 'unclassified'
    check (bloom_mapping_status in ('verified','manually_reviewed','suggested','unclassified')),
  add column if not exists bloom_source_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists pqf_domain_snapshot jsonb not null default '[]'::jsonb;

create table if not exists public.bloom_attempt_evidence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  attempt_question_id uuid not null,
  bloom_level_id uuid references public.bloom_cognitive_levels(id) on delete set null,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  attempted boolean not null default true,
  answered boolean not null,
  correct boolean,
  scored_at timestamptz not null default timezone('utc',now()),
  source_mapping_status text not null default 'unclassified'
    check (source_mapping_status in ('verified','manually_reviewed','suggested','unclassified')),
  foreign key (attempt_id,owner_id) references public.assessment_attempts(id,owner_id) on delete cascade,
  foreign key (attempt_question_id,attempt_id,owner_id)
    references public.assessment_attempt_questions(id,attempt_id,owner_id) on delete cascade,
  unique(owner_id,attempt_question_id,bloom_level_id)
);

alter table public.bloom_cognitive_levels enable row level security;
alter table public.pqf_domains enable row level security;
alter table public.competency_pqf_mappings enable row level security;
alter table public.lesson_cognitive_mappings enable row level security;
alter table public.lesson_knowledge_check_mappings enable row level security;
alter table public.bloom_attempt_evidence enable row level security;

revoke all on table public.bloom_cognitive_levels,public.pqf_domains,
  public.competency_pqf_mappings,public.lesson_cognitive_mappings,
  public.lesson_knowledge_check_mappings,public.bloom_attempt_evidence
  from public,anon;

grant select on table public.bloom_cognitive_levels,public.pqf_domains,
  public.competency_pqf_mappings,public.lesson_cognitive_mappings,
  public.lesson_knowledge_check_mappings
  to authenticated;
grant select on table public.bloom_attempt_evidence to authenticated;
grant select,insert,update,delete on table public.competency_pqf_mappings,
  public.lesson_cognitive_mappings,public.lesson_knowledge_check_mappings
  to service_role;
grant select,insert,update,delete on table public.bloom_attempt_evidence to service_role;

drop policy if exists "cognitive levels readable" on public.bloom_cognitive_levels;
create policy "cognitive levels readable" on public.bloom_cognitive_levels
  for select to authenticated using (true);
drop policy if exists "pqf domains readable" on public.pqf_domains;
create policy "pqf domains readable" on public.pqf_domains
  for select to authenticated using (true);
drop policy if exists "competency pqf mappings readable" on public.competency_pqf_mappings;
create policy "competency pqf mappings readable" on public.competency_pqf_mappings
  for select to authenticated using (true);
drop policy if exists "lesson cognitive mappings readable" on public.lesson_cognitive_mappings;
create policy "lesson cognitive mappings readable" on public.lesson_cognitive_mappings
  for select to authenticated using (exists (
    select 1 from public.learning_lessons l
    where l.id=lesson_cognitive_mappings.lesson_id
      and l.status='published' and l.verification_status='verified'
  ));
drop policy if exists "knowledge check mappings readable" on public.lesson_knowledge_check_mappings;
create policy "knowledge check mappings readable" on public.lesson_knowledge_check_mappings
  for select to authenticated using (exists (
    select 1 from public.learning_lessons l
    where l.id=lesson_knowledge_check_mappings.lesson_id
      and l.status='published' and l.verification_status='verified'
  ));
drop policy if exists "owner bloom evidence" on public.bloom_attempt_evidence;
create policy "owner bloom evidence" on public.bloom_attempt_evidence
  for select to authenticated using ((select auth.uid())=owner_id);

create or replace function public.suggest_bloom_level(p_text text,p_question_type text default null)
returns text
language sql
immutable
set search_path=public,pg_temp
as $$
  select case
    when lower(coalesce(p_text,'')) ~ '(^|[ .])((recall|remember|memorize|list|identify|name|label|match|define)([ .]|$))'
      then 'remembering'
    when lower(coalesce(p_text,'')) ~ '(design|create|compose|develop|generate|formulate|produce|propose|synthesi[sz]e)'
      then 'creating'
    when lower(coalesce(p_text,'')) ~ '(evaluate|judge|defend|criticize|critique|assess|justify|recommend|conclude)'
      then 'evaluating'
    when lower(coalesce(p_text,'')) ~ '(analy[sz]e|differentiate|compare|categorize|experiment|infer|investigate|separate|distinguish|determine)'
      then 'analyzing'
    when lower(coalesce(p_text,'')) ~ '(apply|implement|use|demonstrate|solve|execute|prepare|illustrate|carry out|utili[sz]e)'
      then 'applying'
    when lower(coalesce(p_question_type,''))='situational'
      then 'applying'
    when lower(coalesce(p_question_type,''))='conceptual'
      then 'understanding'
    when lower(coalesce(p_text,'')) ~ '(why|how|explain|understand|describe|discuss|summarize|interpret|give examples)'
      then 'understanding'
    when p_question_type is not null
      then 'understanding'
    else 'unclassified'
  end;
$$;

insert into public.competency_pqf_mappings
  (competency_id,pqf_domain_id,mapping_status,evidence_basis,revision)
select c.id,d.id,'suggested',
  'Application crosswalk based on RA 10968 domain categories; detailed official Level 6 descriptors remain unverified.',
  1
from public.exam_competencies c
cross join public.pqf_domains d
on conflict (competency_id,pqf_domain_id,revision) do nothing;

do $$
declare
  lesson_record record;
  objective_item record;
  check_item record;
  v_level_code text;
  level_id uuid;
  revision_id uuid;
begin
  for lesson_record in
    select l.id,l.learning_objectives,l.knowledge_checks
    from public.learning_lessons l
    where l.status='published' and l.verification_status='verified'
  loop
    select lr.id into revision_id
    from public.lesson_revisions lr
    where lr.lesson_id=lesson_record.id and lr.revision_status='published'
    order by lr.version desc limit 1;

    for objective_item in
      select ordinality::smallint as objective_index,value::text as objective_text
      from jsonb_array_elements_text(coalesce(lesson_record.learning_objectives,'[]'::jsonb))
        with ordinality
    loop
      v_level_code := public.suggest_bloom_level(objective_item.objective_text,null);
      select id into level_id from public.bloom_cognitive_levels b where b.level_code=v_level_code;
      insert into public.lesson_cognitive_mappings
        (lesson_id,revision_id,objective_index,objective_text,cognitive_level_id,
         classification_status,rationale,source,revision)
      values
        (lesson_record.id,revision_id,objective_item.objective_index,objective_item.objective_text,
         level_id,case when v_level_code='unclassified' then 'unclassified' else 'suggested' end,
         'Deterministic keyword and learning-objective verb assessment; action verbs alone are not treated as academic verification.',
         'application-classifier-v1',1)
      on conflict (lesson_id,objective_index,revision) do update set
        revision_id=excluded.revision_id,
        objective_text=excluded.objective_text,
        cognitive_level_id=excluded.cognitive_level_id,
        classification_status=excluded.classification_status,
        rationale=excluded.rationale,
        source=excluded.source;
    end loop;

    for check_item in
      select ordinality::smallint as check_index,
             coalesce(value->>'prompt','') as prompt,
             coalesce(value->>'type','') as question_type
      from jsonb_array_elements(coalesce(lesson_record.knowledge_checks,'[]'::jsonb))
        with ordinality
    loop
      v_level_code := public.suggest_bloom_level(check_item.prompt,check_item.question_type);
      select id into level_id from public.bloom_cognitive_levels b where b.level_code=v_level_code;
      insert into public.lesson_knowledge_check_mappings
        (lesson_id,revision_id,check_index,prompt,question_type,cognitive_level_id,
         classification_status,rationale,source,revision)
      values
        (lesson_record.id,revision_id,check_item.check_index,check_item.prompt,check_item.question_type,
         level_id,case when v_level_code='unclassified' then 'unclassified' else 'suggested' end,
         'Deterministic classification based on prompt content and question structure; no official cognitive-level mapping is claimed.',
         'application-classifier-v1',1)
      on conflict (lesson_id,check_index,revision) do update set
        revision_id=excluded.revision_id,
        prompt=excluded.prompt,
        question_type=excluded.question_type,
        cognitive_level_id=excluded.cognitive_level_id,
        classification_status=excluded.classification_status,
        rationale=excluded.rationale,
        source=excluded.source;
    end loop;
  end loop;
end $$;

create or replace function public.snapshot_generated_question_bloom()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
  v_level_code text;
  level_id uuid;
  pqf_snapshot jsonb;
begin
  v_level_code := public.suggest_bloom_level(
    coalesce(new.question_payload->>'question',new.question_payload::text),
    new.question_type
  );
  select id into level_id
  from public.bloom_cognitive_levels b
  where b.level_code=v_level_code;
  new.bloom_level_id=level_id;
  new.bloom_mapping_status=case when v_level_code='unclassified' then 'unclassified' else 'suggested' end;
  new.bloom_source_snapshot=jsonb_build_object(
    'classifier','application-classifier-v1',
    'classification_status',new.bloom_mapping_status,
    'cognitive_level',v_level_code,
    'rationale','Deterministic prompt/type classification; not academically verified.',
    'difficulty_is_independent',true
  );
  if new.competency_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'domainCode',d.domain_code,'domainName',d.domain_name,
      'pqfLevel',d.pqf_level,'verificationStatus',d.verification_status
    )),'[]'::jsonb)
    into pqf_snapshot
    from public.competency_pqf_mappings cpm
    join public.pqf_domains d on d.id=cpm.pqf_domain_id
    where cpm.competency_id=new.competency_id;
  else
    pqf_snapshot='[]'::jsonb;
  end if;
  new.pqf_domain_snapshot=coalesce(pqf_snapshot,'[]'::jsonb);
  return new;
end $$;

drop trigger if exists snapshot_generated_question_bloom on public.generated_questions;
create trigger snapshot_generated_question_bloom
before insert or update of question_payload,question_type,competency_id
on public.generated_questions
for each row execute function public.snapshot_generated_question_bloom();

create or replace function public.snapshot_assessment_attempt_bloom()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
  source_question record;
begin
  select g.bloom_level_id,g.bloom_mapping_status,g.bloom_source_snapshot,g.pqf_domain_snapshot
    into source_question
  from public.generated_questions g
  where g.id=new.generated_question_id and g.owner_id=new.owner_id;
  new.bloom_level_id=source_question.bloom_level_id;
  new.bloom_mapping_status=coalesce(source_question.bloom_mapping_status,'unclassified');
  new.bloom_source_snapshot=coalesce(source_question.bloom_source_snapshot,'{}'::jsonb);
  new.pqf_domain_snapshot=coalesce(source_question.pqf_domain_snapshot,'[]'::jsonb);
  return new;
end $$;

drop trigger if exists snapshot_assessment_attempt_bloom on public.assessment_attempt_questions;
create trigger snapshot_assessment_attempt_bloom
before insert or update of generated_question_id,question_payload
on public.assessment_attempt_questions
for each row execute function public.snapshot_assessment_attempt_bloom();

create or replace function public.record_phase12_4_bloom_evidence()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
  question record;
begin
  select q.* into question
  from public.assessment_attempt_questions q
  where q.id=new.attempt_question_id
    and q.attempt_id=new.attempt_id
    and q.owner_id=new.owner_id;
  if question.id is null or question.bloom_level_id is null or new.answered is false then
    return new;
  end if;
  insert into public.bloom_attempt_evidence
    (owner_id,attempt_id,attempt_question_id,bloom_level_id,competency_id,
     blueprint_subject_id,attempted,answered,correct,source_mapping_status)
  values
    (new.owner_id,new.attempt_id,new.attempt_question_id,question.bloom_level_id,
     question.competency_id,question.blueprint_subject_id,true,true,new.is_correct,
     question.bloom_mapping_status)
  on conflict (owner_id,attempt_question_id,bloom_level_id) do update set
    attempted=true,answered=true,correct=excluded.correct,scored_at=timezone('utc',now());
  return new;
end $$;

drop trigger if exists record_phase12_4_bloom_evidence on public.assessment_objective_scores;
create trigger record_phase12_4_bloom_evidence
after insert or update of answered,is_correct
on public.assessment_objective_scores
for each row execute function public.record_phase12_4_bloom_evidence();
