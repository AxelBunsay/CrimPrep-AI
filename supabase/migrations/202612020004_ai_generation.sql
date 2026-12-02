create table if not exists public.ai_quota_config (
  id boolean primary key default true,
  app_limit integer not null default 20 check (app_limit >= 1),
  user_limit integer not null default 5 check (user_limit >= 1),
  window_minutes integer not null default 60 check (window_minutes >= 1),
  reservation_timeout_minutes integer not null default 10 check (reservation_timeout_minutes >= 1),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint single_ai_quota_config check (id)
);

insert into public.ai_quota_config (id, app_limit, user_limit)
values (true, 20, 5)
on conflict (id) do nothing;

create table if not exists public.ai_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  status text not null default 'queued' check (status in ('draft', 'queued', 'generating', 'ready', 'failed', 'quota_exhausted', 'abandoned')),
  format text not null check (format in ('quiz', 'essay', 'mixed')),
  objective_count integer not null default 0,
  essay_count integer not null default 0,
  difficulty text not null check (difficulty in ('easy', 'intermediate', 'hard', 'mixed')),
  language text not null check (language in ('english', 'filipino', 'taglish')),
  source_fingerprint text not null,
  configuration_fingerprint text not null,
  allowed_source_chunk_ids uuid[] not null default '{}',
  provider text,
  model text,
  error_message text,
  duplicate_request_key text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  started_at timestamptz,
  completed_at timestamptz,
  constraint ai_job_format_counts check (
    (format = 'quiz' and objective_count >= 1 and essay_count = 0)
    or (format = 'essay' and objective_count = 0 and essay_count >= 1)
    or (format = 'mixed' and objective_count >= 1 and essay_count >= 1)
  )
);

create table if not exists public.generated_questions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.ai_generation_jobs(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  question_type text not null check (question_type in ('multiple_choice', 'true_false', 'identification', 'multiple_response', 'conceptual', 'situational', 'essay')),
  question_payload jsonb not null,
  source_chunk_ids uuid[] not null default '{}',
  pdf_pages integer[] not null default '{}',
  difficulty text not null check (difficulty in ('easy', 'intermediate', 'hard')),
  ai_generated boolean not null default true,
  ambiguous boolean not null default false,
  source_version text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.generated_question_answers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.generated_questions(id) on delete cascade,
  answer_payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (question_id)
);

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  job_id uuid references public.ai_generation_jobs(id) on delete set null,
  provider text not null,
  model text,
  status text not null check (status in ('reserved', 'settled', 'failed', 'rejected', 'abandoned')),
  attempt_id uuid not null unique,
  request_units integer not null default 1 check (request_units >= 0),
  provider_usage jsonb not null default '{}',
  reserved_until timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  settled_at timestamptz
);

create table if not exists public.ai_provider_usage (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text,
  owner_id uuid references auth.users(id) on delete cascade,
  job_id uuid references public.ai_generation_jobs(id) on delete set null,
  attempt_id uuid,
  usage_units integer not null default 0 check (usage_units >= 0),
  usage_unit text not null,
  attempt_status text not null check (attempt_status in ('attempted', 'settled', 'failed')),
  period_start timestamptz not null,
  period_end timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (attempt_id)
);

create table if not exists public.ai_cache (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_fingerprint text not null,
  configuration_fingerprint text not null,
  job_id uuid references public.ai_generation_jobs(id) on delete set null,
  response_payload jsonb not null,
  expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.ai_quota_config enable row level security;
alter table public.ai_generation_jobs enable row level security;
alter table public.generated_questions enable row level security;
alter table public.generated_question_answers enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.ai_provider_usage enable row level security;
alter table public.ai_cache enable row level security;

revoke all on table public.ai_quota_config, public.ai_generation_jobs, public.generated_questions,
  public.generated_question_answers, public.ai_usage_logs, public.ai_provider_usage, public.ai_cache
  from public, anon;
revoke all on table public.generated_question_answers from public, anon, authenticated;

revoke all on table public.ai_quota_config from authenticated;
revoke insert, update, delete on public.ai_generation_jobs, public.generated_questions,
  public.generated_question_answers, public.ai_usage_logs, public.ai_provider_usage, public.ai_cache
  from authenticated;

grant select on public.ai_generation_jobs to authenticated;
grant select on public.generated_questions to authenticated;
grant select on public.ai_usage_logs to authenticated;
grant select on public.ai_provider_usage to authenticated;
grant select on public.ai_cache to authenticated;

create policy "owner ai jobs read" on public.ai_generation_jobs for select
  using ((select auth.uid()) = owner_id);
create policy "owner generated questions read" on public.generated_questions for select
  using ((select auth.uid()) = owner_id);
create policy "owner ai usage read" on public.ai_usage_logs for select
  using ((select auth.uid()) = owner_id);
create policy "owner provider usage read" on public.ai_provider_usage for select
  using ((select auth.uid()) = owner_id);
create policy "owner ai cache read" on public.ai_cache for select
  using ((select auth.uid()) = owner_id);

create unique index if not exists ai_jobs_active_duplicate_idx
  on public.ai_generation_jobs(owner_id, duplicate_request_key)
  where duplicate_request_key is not null and status in ('queued', 'generating', 'ready');
create index if not exists ai_jobs_owner_status_idx on public.ai_generation_jobs(owner_id, status, updated_at desc);
create index if not exists ai_jobs_session_idx on public.ai_generation_jobs(review_session_id);
create index if not exists ai_questions_job_idx on public.generated_questions(job_id);
create index if not exists ai_answers_question_idx on public.generated_question_answers(question_id);
create index if not exists ai_usage_owner_created_idx on public.ai_usage_logs(owner_id, created_at desc);
create index if not exists ai_usage_window_idx on public.ai_usage_logs(status, created_at desc);
create unique index if not exists ai_usage_active_job_reservation_idx
  on public.ai_usage_logs(job_id)
  where status = 'reserved' and job_id is not null;
create index if not exists ai_cache_lookup_idx on public.ai_cache(owner_id, source_fingerprint, configuration_fingerprint);

create or replace function public.validate_ai_question_relations()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  j public.ai_generation_jobs%rowtype;
begin
  select * into j from public.ai_generation_jobs where id = new.job_id;
  if j.id is null or j.owner_id is distinct from new.owner_id or j.review_session_id is distinct from new.review_session_id then
    raise exception 'Question ownership or review-session relationship is invalid';
  end if;
  if not exists (select 1 from public.review_sessions r where r.id = new.review_session_id and r.owner_id = new.owner_id) then
    raise exception 'Question review session is not owner-isolated';
  end if;
  if exists (
    select 1
    from unnest(new.source_chunk_ids) chunk_id
    left join public.material_chunks c on c.id = chunk_id
    where c.id is null or c.owner_id is distinct from new.owner_id or not (chunk_id = any(j.allowed_source_chunk_ids))
  ) then
    raise exception 'Question source chunks are invalid or not allowed by the job';
  end if;
  if cardinality(coalesce(new.pdf_pages, '{}')) > 0 and exists (
    select 1
    from unnest(coalesce(new.pdf_pages, '{}')) page_number
    where page_number < 1
      or not exists (
        select 1
        from public.material_chunks c
        join public.materials m on m.id = c.material_id
        where c.owner_id = new.owner_id
          and m.owner_id = new.owner_id
          and m.material_type = 'pdf'
          and c.id = any(coalesce(new.source_chunk_ids, '{}'))
          and c.pdf_page_start is not null
          and c.pdf_page_end is not null
          and page_number >= c.pdf_page_start
          and page_number <= c.pdf_page_end
      )
  ) then
    raise exception 'Question PDF page references are invalid or outside allowed source chunks';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_ai_question_relations() from public, anon, authenticated;
create trigger validate_ai_question_relations
  before insert or update on public.generated_questions
  for each row execute function public.validate_ai_question_relations();

create or replace function public.invalidate_ai_cache_for_owner()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  p_owner uuid;
begin
  p_owner := coalesce(auth.uid(), null);
  if tg_op = 'DELETE' then p_owner := coalesce(old.owner_id, p_owner); else p_owner := coalesce(new.owner_id, p_owner); end if;
  if p_owner is not null then
    delete from public.ai_cache c where c.owner_id = p_owner;
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.invalidate_ai_cache_for_owner() from public, anon, authenticated;
create trigger invalidate_material_chunk_ai_cache
  after insert or update or delete on public.material_chunks
  for each row execute function public.invalidate_ai_cache_for_owner();
create trigger invalidate_material_ai_cache
  after update or delete on public.materials
  for each row execute function public.invalidate_ai_cache_for_owner();

create or replace function public.create_ai_generation_job(
  p_owner uuid,
  p_review_session_id uuid,
  p_format text,
  p_objective_count integer,
  p_essay_count integer,
  p_difficulty text,
  p_language text,
  p_source_fingerprint text,
  p_configuration_fingerprint text,
  p_allowed_source_chunk_ids uuid[],
  p_duplicate_request_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  job_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Trusted server role required'; end if;
  if p_owner is null then raise exception 'Owner required'; end if;
  if p_format not in ('quiz', 'essay', 'mixed') then raise exception 'Invalid review format'; end if;
  if (p_format = 'quiz' and (p_objective_count < 1 or p_essay_count <> 0))
    or (p_format = 'essay' and (p_objective_count <> 0 or p_essay_count < 1))
    or (p_format = 'mixed' and (p_objective_count < 1 or p_essay_count < 1)) then
    raise exception 'Invalid question counts for review format';
  end if;
  if not exists (select 1 from public.review_sessions r where r.id = p_review_session_id and r.owner_id = p_owner) then
    raise exception 'Review session is not owned by the authenticated user';
  end if;
  if exists (
    select 1 from unnest(p_allowed_source_chunk_ids) chunk_id
    left join public.material_chunks c on c.id = chunk_id
    where c.id is null or c.owner_id is distinct from p_owner
  ) then
    raise exception 'Source chunks are not owned by the authenticated user';
  end if;
  insert into public.ai_generation_jobs(
    owner_id, review_session_id, status, format, objective_count, essay_count,
    difficulty, language, source_fingerprint, configuration_fingerprint,
    allowed_source_chunk_ids, duplicate_request_key
  ) values (
    p_owner, p_review_session_id, 'queued', p_format, p_objective_count, p_essay_count,
    p_difficulty, p_language, p_source_fingerprint, p_configuration_fingerprint,
    p_allowed_source_chunk_ids, p_duplicate_request_key
  ) returning id into job_id;
  return job_id;
exception when unique_violation then
  raise exception 'Duplicate generation job already exists';
  end if;
$$;
revoke execute on function public.create_ai_generation_job(uuid,uuid,text,integer,integer,text,text,text,text,uuid[],text) from public, anon, authenticated;
-- Mutations execute only through a server/service-role context, never from authenticated clients.

create or replace function public.reserve_ai_quota(p_owner uuid, p_job_id uuid)
returns table(reservation_attempt_id uuid, allowed boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c public.ai_quota_config%rowtype;
  window_start timestamptz;
  app_count integer;
  user_count integer;
  attempt uuid := gen_random_uuid();
  timeout_minutes integer;
begin
  if auth.role() is distinct from 'service_role' or p_owner is null or p_job_id is null then
    return query select attempt, false;
    return;
  end if;
  select * into c from public.ai_quota_config where id = true;
  if c.id is null then
    c.app_limit := 20; c.user_limit := 5; c.window_minutes := 60; c.reservation_timeout_minutes := 10;
  end if;
  window_start := timezone('utc', clock_timestamp()) - make_interval(mins => c.window_minutes);
  timeout_minutes := c.reservation_timeout_minutes;

  perform pg_advisory_xact_lock(hashtext('crimprep-ai-app-quota'));
  perform pg_advisory_xact_lock(hashtext(p_owner::text));

  update public.ai_usage_logs
  set status = 'abandoned', settled_at = timezone('utc', clock_timestamp())
  where status = 'reserved'
    and reserved_until is not null
    and reserved_until < timezone('utc', clock_timestamp())
    and coalesce(provider_usage->>'dispatched', 'false') <> 'true';

  select count(*) into app_count
  from public.ai_usage_logs
  where status in ('reserved', 'settled', 'failed')
    and created_at >= window_start;
  select count(*) into user_count
  from public.ai_usage_logs
  where owner_id = p_owner
    and status in ('reserved', 'settled', 'failed')
    and created_at >= window_start;

  if app_count >= c.app_limit or user_count >= c.user_limit then
    return query select attempt, false;
    return;
  end if;

  if not exists (select 1 from public.ai_generation_jobs j where j.id = p_job_id and j.owner_id = p_owner and j.status in ('queued', 'generating')) then
    return query select attempt, false;
    return;
  end if;

  if exists (
    select 1 from public.ai_usage_logs
    where job_id = p_job_id and status = 'reserved'
  ) then
    return query select attempt, false;
    return;
  end if;

  insert into public.ai_usage_logs(owner_id, job_id, provider, status, attempt_id, request_units, reserved_until)
  values (p_owner, p_job_id, 'pending', 'reserved', attempt, 1,
    timezone('utc', clock_timestamp()) + make_interval(mins => timeout_minutes));
  return query select attempt, true;
  end if;
$$;
revoke execute on function public.reserve_ai_quota(uuid,uuid) from public, anon, authenticated;

create or replace function public.settle_ai_usage(
  p_owner uuid,
  p_job_id uuid,
  p_attempt_id uuid,
  p_provider text,
  p_model text,
  p_status text,
  p_usage_units integer,
  p_usage_unit text
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row public.ai_usage_logs%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner is null then return false; end if;
  if p_status not in ('settled', 'failed', 'rejected', 'abandoned') then return false; end if;
  if p_usage_units < 0 then return false; end if;
  if not exists (select 1 from public.ai_generation_jobs j where j.id = p_job_id and j.owner_id = p_owner) then return false; end if;

  select * into row
  from public.ai_usage_logs
  where attempt_id = p_attempt_id
    and owner_id = p_owner
    and job_id = p_job_id
    and status = 'reserved'
    and (
      reserved_until is null
      or reserved_until >= timezone('utc', clock_timestamp())
      or coalesce(provider_usage->>'dispatched', 'false') = 'true'
    )
  for update;
  if row.id is null then return false; end if;
  if p_status in ('rejected', 'abandoned')
    and coalesce(row.provider_usage->>'dispatched', 'false') = 'true' then
    return false;
  end if;

  update public.ai_usage_logs
  set status = p_status,
      job_id = p_job_id,
      provider = p_provider,
      model = p_model,
      request_units = p_usage_units,
      settled_at = timezone('utc', clock_timestamp())
  where id = row.id;

  -- Provider usage is recorded separately by record_ai_provider_attempt.
  -- Settlement changes only the generation-session reservation and must not create
  -- an additional provider usage row.
  return true;
  end if;
$$;
revoke execute on function public.settle_ai_usage(uuid,uuid,uuid,text,text,text,integer,text) from public, anon, authenticated;

create or replace function public.record_ai_provider_attempt(
  p_owner uuid,
  p_job_id uuid,
  p_reservation_attempt_id uuid,
  p_attempt_id uuid,
  p_provider text,
  p_model text,
  p_status text,
  p_usage_units integer,
  p_usage_unit text
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row public.ai_usage_logs%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner is null then return false; end if;
  if p_status not in ('attempted', 'settled', 'failed') or p_usage_units < 0 then return false; end if;
  if not exists (select 1 from public.ai_generation_jobs j where j.id = p_job_id and j.owner_id = p_owner) then return false; end if;

  select * into row
  from public.ai_usage_logs
  where attempt_id = p_reservation_attempt_id
    and owner_id = p_owner
    and job_id = p_job_id
    and status = 'reserved'
  for update;
  if row.id is null then return false; end if;
  if row.reserved_until is not null
    and row.reserved_until < timezone('utc', clock_timestamp())
    and coalesce(row.provider_usage->>'dispatched', 'false') <> 'true' then
    return false;
  end if;

  if exists (
    select 1 from public.ai_provider_usage
    where attempt_id = p_attempt_id
      and (owner_id is distinct from p_owner or job_id is distinct from p_job_id
           or provider is distinct from p_provider or model is distinct from p_model)
  ) then
    return false;
  end if;

  if exists (select 1 from public.ai_provider_usage where attempt_id = p_attempt_id) then
    if p_status = 'attempted' then return true; end if;
    update public.ai_provider_usage
    set attempt_status = p_status,
        usage_units = p_usage_units,
        usage_unit = p_usage_unit,
        period_end = timezone('utc', clock_timestamp())
    where attempt_id = p_attempt_id
      and owner_id = p_owner
      and job_id = p_job_id
      and provider = p_provider
      and model = p_model;
    return found;
  end if;

  update public.ai_usage_logs
  set provider_usage = jsonb_set(coalesce(provider_usage, '{}'::jsonb), '{dispatched}', 'true'::jsonb)
  where attempt_id = p_reservation_attempt_id and owner_id = p_owner and job_id = p_job_id;
  insert into public.ai_provider_usage(owner_id, job_id, attempt_id, provider, model, usage_units, usage_unit, attempt_status, period_start, period_end)
  values (p_owner, p_job_id, p_attempt_id, p_provider, p_model, p_usage_units, p_usage_unit,
    p_status, timezone('utc', clock_timestamp()) - interval '1 hour', timezone('utc', clock_timestamp()));
  return true;
  end if;
$$;
revoke execute on function public.record_ai_provider_attempt(uuid,uuid,uuid,uuid,text,text,text,integer,text) from public, anon, authenticated;

create or replace function public.finalize_ai_generation(
  p_owner uuid,
  p_job_id uuid,
  p_objective_payloads jsonb,
  p_essay_payloads jsonb,
  p_answer_payloads jsonb,
  p_essay_answer_payloads jsonb
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  j public.ai_generation_jobs%rowtype;
  item jsonb;
  question_id uuid;
  answer_index integer := 0;
  essay_answer_index integer := 0;
  source_ids uuid[];
  pdf_ids integer[];
begin
  if auth.role() is distinct from 'service_role' or p_owner is null then return false; end if;
  if p_objective_payloads is null or jsonb_typeof(p_objective_payloads) <> 'array'
    or p_essay_payloads is null or jsonb_typeof(p_essay_payloads) <> 'array'
    or p_answer_payloads is null or jsonb_typeof(p_answer_payloads) <> 'array'
    or p_essay_answer_payloads is null or jsonb_typeof(p_essay_answer_payloads) <> 'array' then
    raise exception 'Finalization payloads must be non-null JSON arrays';
  end if;
  if not exists (
    select 1 from public.ai_usage_logs u
    where u.owner_id = p_owner and u.job_id = p_job_id
      and u.status = 'reserved'
      and (
        u.reserved_until is null
        or u.reserved_until >= timezone('utc', clock_timestamp())
        or coalesce(u.provider_usage->>'dispatched', 'false') = 'true'
      )
  ) then
    raise exception 'Finalization requires a valid unexpired reservation';
  end if;
  if not exists (
    select 1 from public.ai_provider_usage p
    join public.ai_usage_logs u
      on u.owner_id = p.owner_id and u.job_id = p.job_id
    where p.owner_id = p_owner
      and p.job_id = p_job_id
      and p.attempt_status in ('settled', 'attempted')
      and u.status = 'reserved'
      and coalesce(u.provider_usage->>'dispatched', 'false') = 'true'
  ) then
    raise exception 'Finalization requires matching provider-dispatch evidence';
  end if;
  select * into j from public.ai_generation_jobs where id = p_job_id and owner_id = p_owner for update;
  if j.id is null or j.status not in ('generating', 'queued') then return false; end if;

  if jsonb_array_length(p_objective_payloads) <> j.objective_count
    or jsonb_array_length(p_essay_payloads) <> j.essay_count
    or jsonb_array_length(p_answer_payloads) <> j.objective_count
    or jsonb_array_length(p_essay_answer_payloads) <> j.essay_count then
    raise exception 'Incomplete or invalid question set';
  end if;
  if j.format = 'quiz' and j.essay_count <> 0 then raise exception 'Essay questions are not allowed in quiz format'; end if;
  if j.format = 'essay' and j.objective_count <> 0 then raise exception 'Objective questions are not allowed in essay format'; end if;

  for item in select value from jsonb_array_elements(p_objective_payloads)
  loop
    if item is null or jsonb_typeof(item) <> 'object' then raise exception 'Null objective payload elements are invalid'; end if;
    if item ? 'correctAnswer' or item ? 'acceptedAlternatives' or item ? 'explanation'
      or item ? 'expectedKeyConcepts' or item ? 'criteria' or item ? 'answerPayload' or item ? 'answer_payload' then
      raise exception 'Protected grading fields must not be stored in question payloads';
  end if;
    if coalesce(item->>'question_type', item->>'type') not in ('multiple_choice', 'true_false', 'identification', 'multiple_response', 'conceptual', 'situational') then
      raise exception 'Invalid objective question type';
  end if;
    if item->'sourceChunkIds' is null or jsonb_typeof(item->'sourceChunkIds') <> 'array' then
      raise exception 'Objective source references must be a JSON array';
  end if;
    if item->'pdfPages' is not null and jsonb_typeof(item->'pdfPages') <> 'array' then
      raise exception 'Objective PDF pages must be a JSON array';
  end if;
    if (select count(*) from jsonb_object_keys(item) k
        where k not in ('id', 'type', 'question_type', 'question', 'options', 'difficulty', 'subjectReference', 'topicReference', 'sourceChunkIds', 'pdfPages', 'flaggedAmbiguous')) > 0 then
      raise exception 'Objective question payload contains unexpected fields';
  end if;
    source_ids := array(select value::uuid from jsonb_array_elements_text(item->'sourceChunkIds'));
    pdf_ids := case when item->'pdfPages' is null then '{}'::integer[] else array(select value::integer from jsonb_array_elements_text(item->'pdfPages')) end;
    if cardinality(source_ids) = 0 then raise exception 'Objective question has no source reference'; end if;

    question_id := gen_random_uuid();
    insert into public.generated_questions(
      id, owner_id, job_id, review_session_id, question_type, question_payload,
      source_chunk_ids, pdf_pages, difficulty, ai_generated, ambiguous, source_version
    ) values (
      question_id, p_owner, j.id, j.review_session_id,
      coalesce(item->>'question_type', item->>'type', 'conceptual'), item,
      source_ids, pdf_ids,
      coalesce(item->>'difficulty', 'intermediate'), true,
      coalesce((item->>'flaggedAmbiguous')::boolean, false), j.source_fingerprint
    );

    if p_answer_payloads->answer_index is null or jsonb_typeof(p_answer_payloads->answer_index) <> 'object' then
      raise exception 'Invalid protected objective answer payload';
  end if;
    if not (p_answer_payloads->answer_index ? 'correctAnswer')
      or jsonb_typeof(p_answer_payloads->answer_index->'correctAnswer') <> 'string'
      or btrim(p_answer_payloads->answer_index->>'correctAnswer') = '' then
      raise exception 'Objective answer payload requires a correct answer';
  end if;
    insert into public.generated_question_answers(owner_id, question_id, answer_payload)
    values (p_owner, question_id, p_answer_payloads->answer_index);
    answer_index := answer_index + 1;
  end loop;

  for item in select value from jsonb_array_elements(p_essay_payloads)
  loop
    if item is null or jsonb_typeof(item) <> 'object' then raise exception 'Null essay payload elements are invalid'; end if;
    if item ? 'correctAnswer' or item ? 'acceptedAlternatives' or item ? 'explanation'
      or item ? 'expectedKeyConcepts' or item ? 'criteria' or item ? 'answerPayload' or item ? 'answer_payload' then
      raise exception 'Protected grading fields must not be stored in essay payloads';
  end if;
    if item->'sourceChunkIds' is null or jsonb_typeof(item->'sourceChunkIds') <> 'array' then
      raise exception 'Essay source references must be a JSON array';
  end if;
    if item->'pdfPages' is not null and jsonb_typeof(item->'pdfPages') <> 'array' then
      raise exception 'Essay PDF pages must be a JSON array';
  end if;
    if (select count(*) from jsonb_object_keys(item) k
        where k not in ('id', 'prompt', 'difficulty', 'sourceChunkIds', 'pdfPages')) > 0 then
      raise exception 'Essay question payload contains unexpected fields';
  end if;
    source_ids := array(select value::uuid from jsonb_array_elements_text(item->'sourceChunkIds'));
    pdf_ids := case when item->'pdfPages' is null then '{}'::integer[] else array(select value::integer from jsonb_array_elements_text(item->'pdfPages')) end;
    if cardinality(source_ids) = 0 then raise exception 'Essay question has no source reference'; end if;

    question_id := gen_random_uuid();
    insert into public.generated_questions(
      id, owner_id, job_id, review_session_id, question_type, question_payload,
      source_chunk_ids, pdf_pages, difficulty, ai_generated, ambiguous, source_version
    ) values (
      question_id, p_owner, j.id, j.review_session_id, 'essay', item,
      source_ids, pdf_ids,
      coalesce(item->>'difficulty', 'intermediate'), true, false, j.source_fingerprint
    );

    if p_essay_answer_payloads->essay_answer_index is null or jsonb_typeof(p_essay_answer_payloads->essay_answer_index) <> 'object' then
      raise exception 'Invalid protected essay answer payload';
  end if;
    if not (p_essay_answer_payloads->essay_answer_index ? 'expectedKeyConcepts')
      or jsonb_typeof(p_essay_answer_payloads->essay_answer_index->'expectedKeyConcepts') <> 'array'
      or jsonb_array_length(p_essay_answer_payloads->essay_answer_index->'expectedKeyConcepts') < 1
      or not (p_essay_answer_payloads->essay_answer_index ? 'criteria')
      or jsonb_typeof(p_essay_answer_payloads->essay_answer_index->'criteria') <> 'array'
      or jsonb_array_length(p_essay_answer_payloads->essay_answer_index->'criteria') < 1 then
      raise exception 'Essay answer payload requires key concepts and criteria';
  end if;
    insert into public.generated_question_answers(owner_id, question_id, answer_payload)
    values (p_owner, question_id, p_essay_answer_payloads->essay_answer_index);
    essay_answer_index := essay_answer_index + 1;
  end loop;

  update public.ai_generation_jobs
  set status = 'ready', completed_at = timezone('utc', clock_timestamp()), updated_at = timezone('utc', clock_timestamp())
  where id = j.id;
  return true;
end;
$$;
revoke execute on function public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb) from public, anon, authenticated;

create or replace function public.update_ai_generation_status(
  p_owner uuid,
  p_job_id uuid,
  p_status text,
  p_error_message text default null,
  p_provider text default null,
  p_model text default null
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_status text;
begin
  if auth.role() is distinct from 'service_role' or p_owner is null or p_status not in ('draft', 'queued', 'generating', 'failed', 'quota_exhausted', 'abandoned') then
    return false;
  end if;
  select status into current_status
  from public.ai_generation_jobs
  where id = p_job_id and owner_id = p_owner
  for update;
  if current_status is null then return false; end if;
  if current_status in ('ready', 'failed', 'quota_exhausted', 'abandoned') and p_status <> current_status then return false; end if;
  if current_status = 'draft' and p_status not in ('queued', 'failed', 'abandoned') then return false; end if;
  if current_status = 'queued' and p_status not in ('generating', 'failed', 'quota_exhausted', 'abandoned') then return false; end if;
  if p_status = 'ready' then return false; end if;
  if current_status = 'generating' and p_status not in ('failed', 'abandoned') then return false; end if;

  update public.ai_generation_jobs
  set status = p_status,
      error_message = p_error_message,
      provider = p_provider,
      model = p_model,
      started_at = case when p_status = 'generating' and started_at is null then timezone('utc', clock_timestamp()) else started_at end,
      completed_at = case when p_status in ('ready', 'failed', 'quota_exhausted', 'abandoned') then timezone('utc', clock_timestamp()) else completed_at end,
      updated_at = timezone('utc', clock_timestamp())
  where id = p_job_id and owner_id = p_owner
    and not (status = 'ready' and p_status <> 'ready');
  return found;
end;
$$;
revoke execute on function public.update_ai_generation_status(uuid,uuid,text,text,text,text) from public, anon, authenticated;

create or replace function public.store_ai_cache(
  p_owner uuid,
  p_job_id uuid,
  p_source_fingerprint text,
  p_configuration_fingerprint text,
  p_response_payload jsonb,
  p_ttl_minutes integer default 1440
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  j public.ai_generation_jobs%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner is null or p_ttl_minutes < 1 or p_ttl_minutes > 10080 then return false; end if;
  if p_response_payload is null or jsonb_typeof(p_response_payload) <> 'object'
    or p_response_payload ? 'correctAnswer' or p_response_payload ? 'acceptedAlternatives'
    or p_response_payload ? 'explanation' or p_response_payload ? 'expectedKeyConcepts'
    or p_response_payload ? 'criteria' or p_response_payload ? 'answerPayload'
    or p_response_payload ? 'answer_payload' or p_response_payload ? 'answers'
    or (select count(*) from jsonb_object_keys(p_response_payload) k
        where k not in ('objectiveCount', 'essayCount', 'sourceFingerprint', 'configurationFingerprint')) > 0 then
    raise exception 'Cache payload must use the strict public allowlist';
  end if;
  if p_response_payload ? 'objectiveCount'
    and (jsonb_typeof(p_response_payload->'objectiveCount') <> 'number'
         or (p_response_payload->>'objectiveCount')::integer < 0) then
    raise exception 'Cache objectiveCount must be a non-negative integer';
  end if;
  if p_response_payload ? 'essayCount'
    and (jsonb_typeof(p_response_payload->'essayCount') <> 'number'
         or (p_response_payload->>'essayCount')::integer < 0) then
    raise exception 'Cache essayCount must be a non-negative integer';
  end if;
  if p_response_payload ? 'sourceFingerprint'
    and (jsonb_typeof(p_response_payload->'sourceFingerprint') <> 'string'
         or btrim(p_response_payload->>'sourceFingerprint') = '') then
    raise exception 'Cache sourceFingerprint must be a non-empty string';
  end if;
  if p_response_payload ? 'configurationFingerprint'
    and (jsonb_typeof(p_response_payload->'configurationFingerprint') <> 'string'
         or btrim(p_response_payload->>'configurationFingerprint') = '') then
    raise exception 'Cache configurationFingerprint must be a non-empty string';
  end if;

  select * into j
  from public.ai_generation_jobs
  where id = p_job_id and owner_id = p_owner and status = 'ready';
  if j.id is null then return false; end if;
  if p_source_fingerprint is distinct from j.source_fingerprint
    or p_configuration_fingerprint is distinct from j.configuration_fingerprint then
    raise exception 'Cache fingerprints must match the associated ready job';
  end if;
  if p_response_payload ? 'sourceFingerprint'
    and p_response_payload->>'sourceFingerprint' is distinct from j.source_fingerprint then
    raise exception 'Cache sourceFingerprint conflicts with the ready job';
  end if;
  if p_response_payload ? 'configurationFingerprint'
    and p_response_payload->>'configurationFingerprint' is distinct from j.configuration_fingerprint then
    raise exception 'Cache configurationFingerprint conflicts with the ready job';
  end if;
  insert into public.ai_cache(owner_id, source_fingerprint, configuration_fingerprint, job_id, response_payload, expires_at)
  values (p_owner, p_source_fingerprint, p_configuration_fingerprint, p_job_id, p_response_payload,
    timezone('utc', clock_timestamp()) + make_interval(mins => p_ttl_minutes));
  return true;
end;
$$;
revoke execute on function public.store_ai_cache(uuid,uuid,text,text,jsonb,integer) from public, anon, authenticated;

grant execute on function public.create_ai_generation_job(uuid,uuid,text,integer,integer,text,text,text,text,uuid[],text) to service_role;
grant execute on function public.reserve_ai_quota(uuid,uuid) to service_role;
grant execute on function public.settle_ai_usage(uuid,uuid,uuid,text,text,text,integer,text) to service_role;
grant execute on function public.record_ai_provider_attempt(uuid,uuid,uuid,uuid,text,text,text,integer,text) to service_role;
grant execute on function public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb) to service_role;
grant execute on function public.update_ai_generation_status(uuid,uuid,text,text,text,text) to service_role;
grant execute on function public.store_ai_cache(uuid,uuid,text,text,jsonb,integer) to service_role;
