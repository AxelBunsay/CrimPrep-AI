-- Additive, version-bound academic review lifecycle for lesson revisions.
create table public.learning_content_reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  scope text not null check (scope in ('author','academic','publisher','synthetic_author','synthetic_reviewer','synthetic_publisher')),
  synthetic_owner uuid references auth.users(id) on delete cascade,
  assigned_at timestamptz not null default clock_timestamp(),
  assigned_by uuid references auth.users(id),
  check ((scope like 'synthetic_%') = (synthetic_owner is not null))
);
alter table public.learning_content_reviewers enable row level security;
revoke all on public.learning_content_reviewers from public, anon, authenticated;
grant select on public.learning_content_reviewers to authenticated;
grant select, insert, update, delete on public.learning_content_reviewers to service_role;
create policy "users read their own academic workflow role" on public.learning_content_reviewers
for select to authenticated using (user_id=(select auth.uid()));

create table public.learning_content_reviews (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
  revision_id uuid not null references public.lesson_revisions(id) on delete restrict,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  author_id uuid not null references auth.users(id),
  synthetic_owner uuid references auth.users(id),
  state text not null check (state in ('draft','under_review','approved','rejected','revision_requested','published','withdrawn')),
  state_version integer not null default 0 check (state_version >= 0),
  assigned_reviewer uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  submitted_at timestamptz,
  decided_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique(revision_id),
  check ((state in ('approved','published') and approved_by is not null) or state not in ('approved','published')),
  check ((synthetic_owner is null) or (author_id = synthetic_owner))
);
create index learning_content_reviews_queue on public.learning_content_reviews(state, submitted_at, id);
alter table public.learning_content_reviews enable row level security;
revoke all on public.learning_content_reviews from public, anon, authenticated;
grant select on public.learning_content_reviews to authenticated;
grant select, insert, update, delete on public.learning_content_reviews to service_role;
grant select, insert, update on public.lesson_revisions to service_role;
grant update on public.learning_lessons, public.learning_modules to service_role;

create table public.learning_content_review_events (
  id bigint generated always as identity primary key,
  review_id uuid not null references public.learning_content_reviews(id) on delete restrict,
  revision_id uuid not null references public.lesson_revisions(id) on delete restrict,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('submitted','assigned','approve','approved','reject','request_revision','resubmitted','publish','published','withdrawn')),
  from_state text,
  to_state text not null,
  state_version integer not null,
  comment text not null default '',
  occurred_at timestamptz not null default clock_timestamp(),
  unique(review_id, state_version)
);
alter table public.learning_content_review_events enable row level security;
revoke all on public.learning_content_review_events from public, anon, authenticated;
grant select on public.learning_content_review_events to authenticated;
grant select, insert on public.learning_content_review_events to service_role;

drop policy if exists "published revisions are readable" on public.lesson_revisions;
create policy "current published lesson revisions are readable" on public.lesson_revisions
for select to authenticated using (
  revision_status='published' and exists(select 1 from public.learning_lessons l
    join public.learning_modules m on m.id=l.module_id and m.status='published'
    where l.id=lesson_revisions.lesson_id and l.status='published'
      and l.verification_status='verified' and l.source_version=lesson_revisions.version)
);

create policy "authors and assigned reviewers read lesson reviews" on public.learning_content_reviews
for select to authenticated using (
  exists (select 1 from public.learning_content_reviewers r where r.user_id = (select auth.uid())
    and ((r.scope in ('author','synthetic_author') and author_id = r.user_id)
      or (r.scope in ('academic','publisher') and assigned_reviewer = r.user_id)
      or (r.scope = 'publisher' and learning_content_reviews.state = 'under_review' and learning_content_reviews.assigned_reviewer is null)
      or (r.scope = 'synthetic_reviewer' and assigned_reviewer = r.user_id)
      or (r.scope = 'synthetic_publisher' and learning_content_reviews.synthetic_owner = r.synthetic_owner)))
);
create policy "participants read lesson review events" on public.learning_content_review_events
for select to authenticated using (exists (
  select 1 from public.learning_content_reviews w join public.learning_content_reviewers r
    on r.user_id = (select auth.uid())
  where w.id = review_id and ((r.scope in ('author','synthetic_author') and w.author_id = r.user_id)
    or (r.scope in ('academic','publisher') and w.assigned_reviewer = r.user_id)
    or (r.scope = 'publisher' and w.state = 'under_review' and w.assigned_reviewer is null)
    or (r.scope = 'synthetic_reviewer' and w.assigned_reviewer = r.user_id)
    or (r.scope = 'synthetic_publisher' and w.synthetic_owner = r.synthetic_owner))
));

create function public.guard_learning_content_review_immutability() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Lesson review records are append-only'; end if;
  if (to_jsonb(new) - array['state','state_version','assigned_reviewer','approved_by','submitted_at','decided_at','published_at'])
     is distinct from (to_jsonb(old) - array['state','state_version','assigned_reviewer','approved_by','submitted_at','decided_at','published_at']) then
    raise exception 'Lesson review identity and content version are immutable';
  end if;
  if (to_jsonb(new) - array['lesson_id','revision_id','content_sha256','author_id','synthetic_owner','created_at','id'])
       is distinct from (to_jsonb(old) - array['lesson_id','revision_id','content_sha256','author_id','synthetic_owner','created_at','id'])
     and current_setting('app.lesson_review_transition', true) is distinct from old.id::text then
    raise exception 'Use the lesson review transition function';
  end if;
  return new;
end $$;
revoke all on function public.guard_learning_content_review_immutability() from public, anon, authenticated;
create trigger learning_content_review_guard before update or delete on public.learning_content_reviews
for each row execute function public.guard_learning_content_review_immutability();

create function public.guard_learning_content_review_event() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op <> 'INSERT' then raise exception 'Lesson review events are append-only'; end if;
  if current_setting('app.lesson_review_transition', true) is distinct from new.review_id::text
     or not exists(select 1 from public.learning_content_reviews w where w.id=new.review_id
       and w.state_version=new.state_version and w.state=new.to_state) then
    raise exception 'Lesson review events must match a workflow transition';
  end if;
  return new;
end $$;
revoke all on function public.guard_learning_content_review_event() from public, anon, authenticated;
create trigger learning_content_review_event_guard before insert or update or delete on public.learning_content_review_events
for each row execute function public.guard_learning_content_review_event();

create function public.transition_learning_content_review(
  p_review_id uuid, p_expected integer, p_action text, p_actor uuid, p_comment text default '', p_reviewer uuid default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.learning_content_reviews; actor_scope text; reviewer_scope text; target text; next_action text;
begin
  if current_user <> 'service_role' then raise exception 'Trusted server required'; end if;
  select * into strict w from public.learning_content_reviews where id=p_review_id for update;
  if w.state_version <> p_expected then return jsonb_build_object('ok',false,'error','stale_decision','stateVersion',w.state_version); end if;
  select scope into actor_scope from public.learning_content_reviewers where user_id=p_actor
    and (synthetic_owner is not distinct from w.synthetic_owner);
  if actor_scope is null then raise exception 'Workflow role required'; end if;
  if w.synthetic_owner is not null and actor_scope not like 'synthetic_%' then raise exception 'Synthetic scope denied'; end if;
  if w.synthetic_owner is null and actor_scope like 'synthetic_%' then raise exception 'Synthetic scope denied'; end if;
  target := w.state; next_action := p_action;
  if p_action='submit' or p_action='resubmit' then
    if actor_scope not in ('author','synthetic_author') or w.author_id <> p_actor then raise exception 'Author access required'; end if;
    if w.state <> 'draft' then raise exception 'Create a new immutable revision before resubmission'; end if;
    if not exists (select 1 from public.lesson_revisions r where r.id=w.revision_id and r.lesson_id=w.lesson_id and r.revision_status in ('draft','pending_verification')) then raise exception 'Draft revision unavailable'; end if;
    if encode(extensions.digest((select content_snapshot::text from public.lesson_revisions where id=w.revision_id),'sha256'),'hex') <> w.content_sha256 then raise exception 'Reviewed content hash changed'; end if;
    target:='under_review'; next_action:=case when p_action='resubmit' then 'resubmitted' else 'submitted' end;
  elsif p_action in ('approve','reject','request_revision') then
    if actor_scope not in ('academic','synthetic_reviewer') then raise exception 'Academic reviewer access required'; end if;
    if p_actor=w.author_id then raise exception 'Authors cannot review their own lesson'; end if;
    if w.state <> 'under_review' then raise exception 'Invalid reviewer decision state'; end if;
    if w.assigned_reviewer is distinct from p_actor then raise exception 'Reviewer is not assigned to this submission'; end if;
    if encode(extensions.digest((select content_snapshot::text from public.lesson_revisions where id=w.revision_id),'sha256'),'hex') <> w.content_sha256 then raise exception 'Reviewed content hash changed'; end if;
    if length(trim(coalesce(p_comment,''))) < 10 then raise exception 'A substantive review comment is required'; end if;
    target:=case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'revision_requested' end;
    if p_action='approve' then
      if not exists(select 1 from public.lesson_references lr join public.academic_references ar on ar.id=lr.reference_id
        where lr.lesson_id=w.lesson_id and ar.verification_status='verified') then raise exception 'Verified lesson source provenance is required'; end if;
    end if;
  elsif p_action='assign' then
    if actor_scope not in ('publisher','synthetic_publisher') then raise exception 'Publisher access required'; end if;
    if w.state <> 'under_review' then raise exception 'Invalid assignment state'; end if;
    select scope into reviewer_scope from public.learning_content_reviewers where user_id=p_reviewer
      and synthetic_owner is not distinct from w.synthetic_owner;
    if reviewer_scope is null or reviewer_scope not in ('academic','synthetic_reviewer') or p_reviewer=w.author_id then raise exception 'Independent reviewer assignment required'; end if;
    perform set_config('app.lesson_review_transition',w.id::text,true);
    update public.learning_content_reviews set assigned_reviewer=p_reviewer,state_version=state_version+1 where id=w.id;
    insert into public.learning_content_review_events(review_id,revision_id,content_sha256,actor_id,action,from_state,to_state,state_version,comment)
    values(w.id,w.revision_id,w.content_sha256,p_actor,'assigned',w.state,w.state,w.state_version+1,coalesce(p_comment,''));
    perform set_config('app.lesson_review_transition','',true);
    return jsonb_build_object('ok',true,'state',w.state,'stateVersion',w.state_version+1);
  elsif p_action='publish' then
    if actor_scope not in ('publisher','synthetic_publisher') then raise exception 'Publisher access required'; end if;
    if w.state <> 'approved' or w.assigned_reviewer is null or w.approved_by is null then raise exception 'Approved lesson and independent reviewer required'; end if;
    if p_actor=w.author_id or p_actor=w.approved_by or p_actor=w.assigned_reviewer then raise exception 'Independent publisher required'; end if;
    if w.revision_id is distinct from (select r.id from public.lesson_revisions r where r.lesson_id=w.lesson_id order by r.version desc limit 1) then raise exception 'Only latest approved revision may be published'; end if;
    if encode(extensions.digest((select content_snapshot::text from public.lesson_revisions where id=w.revision_id),'sha256'),'hex') <> w.content_sha256 then raise exception 'Approved content hash changed'; end if;
    perform set_config('app.lesson_review_transition',w.id::text,true);
    update public.lesson_revisions set revision_status='published' where id=w.revision_id;
    update public.learning_lessons l set
      title = coalesce(r.content_snapshot->>'title',l.title),
      introduction = coalesce(r.content_snapshot->>'introduction',l.introduction),
      learning_objectives = coalesce(r.content_snapshot->'learning_objectives',r.content_snapshot->'objectives',l.learning_objectives),
      sections = coalesce(r.content_snapshot->'sections',l.sections),
      key_terms = coalesce(r.content_snapshot->'key_terms',l.key_terms),
      review_points = coalesce(r.content_snapshot->'review_points',l.review_points),
      summary = coalesce(r.content_snapshot->>'summary',l.summary),
      knowledge_checks = coalesce(r.content_snapshot->'knowledge_checks',l.knowledge_checks),
      source_version = r.version,status='published',verification_status='verified',published_at=clock_timestamp()
    from public.lesson_revisions r where l.id=w.lesson_id and r.id=w.revision_id;
    update public.learning_modules set status='published' where id=(select module_id from public.learning_lessons where id=w.lesson_id);
    target:='published';
  else raise exception 'Invalid lesson review action'; end if;
  perform set_config('app.lesson_review_transition',w.id::text,true);
  update public.learning_content_reviews set state=target,state_version=state_version+1,
    assigned_reviewer=case when p_action in ('approve','reject','request_revision') then p_actor else assigned_reviewer end,
    approved_by=case when p_action='approve' then p_actor else approved_by end,
    submitted_at=case when p_action in ('submit','resubmit') then clock_timestamp() else submitted_at end,
    decided_at=case when p_action in ('approve','reject','request_revision') then clock_timestamp() else decided_at end,
    published_at=case when p_action='publish' then clock_timestamp() else published_at end
  where id=w.id;
  insert into public.learning_content_review_events(review_id,revision_id,content_sha256,actor_id,action,from_state,to_state,state_version,comment)
  values(w.id,w.revision_id,w.content_sha256,p_actor,next_action,w.state,target,w.state_version+1,coalesce(p_comment,''));
  perform set_config('app.lesson_review_transition','',true);
  return jsonb_build_object('ok',true,'state',target,'stateVersion',w.state_version+1);
end $$;
revoke all on function public.transition_learning_content_review(uuid,integer,text,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.transition_learning_content_review(uuid,integer,text,uuid,text,uuid) to service_role;

create function public.create_lesson_review_submission(p_lesson_id uuid,p_revision_id uuid,p_author uuid,p_synthetic_owner uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_row uuid; v_scope text; v_hash text; v_version integer; v_status text;
begin
  if current_user <> 'service_role' then raise exception 'Trusted server required'; end if;
  select scope into v_scope from public.learning_content_reviewers where user_id=p_author and scope in ('author','synthetic_author') and synthetic_owner is not distinct from p_synthetic_owner;
  if v_scope is null then raise exception 'Author role required'; end if;
  select r.version,r.revision_status,encode(extensions.digest(r.content_snapshot::text,'sha256'),'hex') into v_version,v_status,v_hash
  from public.lesson_revisions r where r.id=p_revision_id and r.lesson_id=p_lesson_id;
  if not found or v_status not in ('draft','pending_verification') then raise exception 'Draft revision unavailable'; end if;
  if exists(select 1 from public.learning_content_reviews where revision_id=p_revision_id) then raise exception 'Revision already submitted'; end if;
  insert into public.learning_content_reviews(lesson_id,revision_id,content_sha256,author_id,synthetic_owner,state)
  values(p_lesson_id,p_revision_id,v_hash,p_author,p_synthetic_owner,'draft') returning id into v_row;
  return v_row;
end $$;
revoke all on function public.create_lesson_review_submission(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.create_lesson_review_submission(uuid,uuid,uuid,uuid) to service_role;

create function public.create_lesson_draft_revision(p_lesson_id uuid,p_author uuid,p_snapshot jsonb,p_note text,p_synthetic_owner uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_scope text; v_version integer; v_revision uuid; v_review uuid; v_hash text;
begin
  if current_user <> 'service_role' then raise exception 'Trusted server required'; end if;
  if jsonb_typeof(p_snapshot)<>'object' or length(trim(coalesce(p_snapshot->>'title','')))<3
    or jsonb_typeof(coalesce(p_snapshot->'learning_objectives','[]'::jsonb))<>'array'
    or jsonb_typeof(coalesce(p_snapshot->'knowledge_checks','[]'::jsonb))<>'array' then raise exception 'Invalid lesson snapshot'; end if;
  select scope into v_scope from public.learning_content_reviewers where user_id=p_author
    and scope in ('author','synthetic_author') and synthetic_owner is not distinct from p_synthetic_owner;
  if v_scope is null then raise exception 'Author role required'; end if;
  if not exists(select 1 from public.learning_lessons where id=p_lesson_id) then raise exception 'Lesson unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_lesson_id::text,0));
  select coalesce(max(version),0)+1 into v_version from public.lesson_revisions where lesson_id=p_lesson_id;
  insert into public.lesson_revisions(lesson_id,version,content_snapshot,revision_note,revision_status)
    values(p_lesson_id,v_version,p_snapshot,left(trim(coalesce(p_note,'')),1000),'draft') returning id into v_revision;
  v_hash:=encode(extensions.digest((select content_snapshot::text from public.lesson_revisions where id=v_revision),'sha256'),'hex');
  insert into public.learning_content_reviews(lesson_id,revision_id,content_sha256,author_id,synthetic_owner,state)
    values(p_lesson_id,v_revision,v_hash,p_author,p_synthetic_owner,'draft') returning id into v_review;
  return v_review;
end $$;
revoke all on function public.create_lesson_draft_revision(uuid,uuid,jsonb,text,uuid) from public, anon, authenticated;
grant execute on function public.create_lesson_draft_revision(uuid,uuid,jsonb,text,uuid) to service_role;

create function public.learning_content_review_hash_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
   if exists(select 1 from public.learning_content_reviews w where w.revision_id=old.id) then
     raise exception 'Submitted lesson revision is immutable; create a new revision';
   end if;
   return old;
 end if;
 if exists(select 1 from public.learning_content_reviews w where w.revision_id=old.id)
   and (to_jsonb(new)-array['revision_status']) is distinct from (to_jsonb(old)-array['revision_status']) then
   raise exception 'Submitted lesson revision is immutable; create a new revision';
 end if;
 if new.revision_status is distinct from old.revision_status and new.revision_status='published'
   and current_setting('app.lesson_review_transition',true) is null then raise exception 'Use academic publication workflow'; end if;
 return new;
end $$;
revoke all on function public.learning_content_review_hash_guard() from public, anon, authenticated;
create trigger learning_content_review_hash_guard before update or delete on public.lesson_revisions
for each row execute function public.learning_content_review_hash_guard();
