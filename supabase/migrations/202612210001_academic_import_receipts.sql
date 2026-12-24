-- Draft-only academic import. No catalog areas or real approvals are seeded.
create table public.academic_import_manifests (
 id uuid primary key default gen_random_uuid(),
 namespace text not null, package_version text not null,
 author_id uuid not null references auth.users(id), synthetic_owner uuid references auth.users(id),
 payload jsonb not null, payload_sha256 text not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(namespace,package_version)
);
create table public.academic_import_decisions (
 manifest_id uuid not null references public.academic_import_manifests(id) on delete restrict,
 kind text not null check(kind in ('curator','operator')),
 actor_id uuid not null references auth.users(id),
 payload_sha256 text not null, comment text not null check(length(trim(comment))>=10),
 decided_at timestamptz not null default clock_timestamp(), primary key(manifest_id,kind)
);
create table public.academic_import_receipts (
 manifest_id uuid not null references public.academic_import_manifests(id) on delete restrict,
 entry_key text not null, lesson_id uuid not null references public.learning_lessons(id) on delete restrict,
 revision_id uuid not null references public.lesson_revisions(id) on delete restrict,
 review_id uuid not null references public.learning_content_reviews(id) on delete restrict,
 actor_id uuid not null references auth.users(id), payload_sha256 text not null,
 completed_at timestamptz not null default clock_timestamp(), primary key(manifest_id,entry_key),
 unique(lesson_id,payload_sha256)
);
alter table public.academic_import_manifests enable row level security;
alter table public.academic_import_decisions enable row level security;
alter table public.academic_import_receipts enable row level security;
revoke all on public.academic_import_manifests,public.academic_import_decisions,public.academic_import_receipts from public,anon,authenticated;
grant select,insert on public.academic_import_manifests,public.academic_import_decisions,public.academic_import_receipts to service_role;
-- No learner SELECT policies: even approved mappings do not expose draft content.
create function public.guard_academic_import_record() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op<>'INSERT' then raise exception 'Import evidence is immutable'; end if;
 if current_user<>'service_role' or current_setting('app.academic_import_write',true) is distinct from tg_table_name then
  raise exception 'Use authorized import workflow';
 end if;
 return new;
end $$;
revoke all on function public.guard_academic_import_record() from public,anon,authenticated;
create trigger academic_manifest_guard before insert or update or delete on public.academic_import_manifests for each row execute function public.guard_academic_import_record();
create trigger academic_decision_guard before insert or update or delete on public.academic_import_decisions for each row execute function public.guard_academic_import_record();
create trigger academic_receipt_guard before insert or update or delete on public.academic_import_receipts for each row execute function public.guard_academic_import_record();

create function public.validate_academic_import_payload(p jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare e jsonb; q jsonb; v jsonb; dest jsonb; snap jsonb; v_prefix text;
begin
 if p is null or jsonb_typeof(p)<>'object' or p->'schema_version' is distinct from '1'::jsonb
 or jsonb_typeof(p->'entries') is distinct from 'array' then raise exception 'Invalid manifest'; end if;
 if exists(select 1 from jsonb_object_keys(p) k where k not in ('schema_version','entries')) then raise exception 'Unknown manifest fields'; end if;
 if jsonb_array_length(p->'entries') not between 1 and 20 or octet_length(p::text)>1000000 then raise exception 'Manifest size rejected'; end if;
 if (select count(distinct item.value->>'entry_key') from jsonb_array_elements(p->'entries') item)<>jsonb_array_length(p->'entries') then raise exception 'Duplicate entry keys'; end if;
 for e in select value from jsonb_array_elements(p->'entries') loop
  if jsonb_typeof(e)<>'object' or exists(select 1 from jsonb_object_keys(e) k where k not in
   ('entry_key','source_sha256','destination','snapshot','outcomes','reference_ids','competency_ids','unresolved_decisions')) then raise exception 'Invalid entry fields'; end if;
  if coalesce(e->>'entry_key','') !~ '^[A-Za-z0-9_-]{1,80}$' or coalesce(e->>'source_sha256','') !~ '^[0-9a-f]{64}$'
    or e->'unresolved_decisions' is distinct from '[]'::jsonb then raise exception 'Unresolved mapping or invalid source hash'; end if;
  dest:=e->'destination'; snap:=e->'snapshot';
  if jsonb_typeof(dest) is distinct from 'object' or jsonb_typeof(snap) is distinct from 'object' then raise exception 'Resolved destination and snapshot required'; end if;
  if exists(select 1 from jsonb_object_keys(dest) k where k not in ('mode','subject_id','coverage_id','module_id','lesson_id','expected_revision_id','expected_version','slug')) then raise exception 'Unknown destination field'; end if;
  if coalesce(dest->>'mode','') not in ('new_revision','new_lesson') then raise exception 'Structural area/module changes are blocked'; end if;
  if not exists(select 1 from public.learning_modules m join public.learning_coverage_areas a on a.id=m.coverage_area_id
    where m.id=(dest->>'module_id')::uuid and a.id=(dest->>'coverage_id')::uuid and a.blueprint_subject_id=(dest->>'subject_id')::uuid)
    then raise exception 'Destination chain mismatch'; end if;
  if dest->>'mode'='new_revision' then
   if not exists(select 1 from public.learning_lessons l join public.lesson_revisions r on r.lesson_id=l.id
     where l.id=(dest->>'lesson_id')::uuid and l.module_id=(dest->>'module_id')::uuid
     and r.id=(dest->>'expected_revision_id')::uuid and r.version=(dest->>'expected_version')::integer and l.source_version=r.version)
    then raise exception 'Stale or invalid predecessor'; end if;
  else
   if dest ?| array['lesson_id','expected_revision_id','expected_version'] or coalesce(dest->>'slug','') !~ '^[a-z0-9][a-z0-9-]{2,100}$' then raise exception 'Invalid new lesson destination'; end if;
  end if;
  if exists(select 1 from jsonb_object_keys(snap) k where k not in ('title','introduction','learning_objectives','sections','key_terms','review_points','summary','knowledge_checks')) then raise exception 'Unknown snapshot fields'; end if;
  if jsonb_typeof(snap->'title') is distinct from 'string' or length(trim(snap->>'title')) not between 3 and 240
   or jsonb_typeof(snap->'introduction') is distinct from 'string' or length(snap->>'introduction')>5000
   or jsonb_typeof(snap->'summary') is distinct from 'string' or length(snap->>'summary')>5000
   then raise exception 'Invalid snapshot text'; end if;
  foreach v in array array[snap->'learning_objectives',snap->'sections',snap->'key_terms',snap->'review_points',snap->'knowledge_checks',e->'outcomes',e->'reference_ids',e->'competency_ids'] loop
   if jsonb_typeof(v) is distinct from 'array' then raise exception 'Required array missing'; end if;
   if jsonb_array_length(v)>100 then raise exception 'Array limit exceeded'; end if;
  end loop;
  if jsonb_array_length(snap->'learning_objectives')=0 or jsonb_array_length(e->'outcomes')=0
   or jsonb_array_length(e->'reference_ids')=0 or jsonb_array_length(e->'competency_ids')=0 then raise exception 'Mapping provenance required'; end if;
  for v in select value from jsonb_array_elements(snap->'learning_objectives') loop
   if jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 3 and 500 then raise exception 'Invalid objective'; end if;
  end loop;
  select case subject_code when 'criminal_law_jurisprudence' then 'CLJ'
    when 'crime_detection_investigation' then 'CDI' when 'criminology' then 'CRIMINOLOGY'
    when 'law_enforcement_administration' then 'LEA' when 'forensic_science' then 'FS'
    when 'correctional_administration' then 'CA' end into v_prefix
    from public.exam_blueprint_subjects where id=(dest->>'subject_id')::uuid;
  if v_prefix is null then raise exception 'Unsupported curriculum subject'; end if;
  for v in select value from jsonb_array_elements(e->'outcomes') loop
   if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^[A-Z]+:[0-9]+[.][0-9]+@[A-Za-z0-9_-]+$' then raise exception 'Edition-bound outcome required'; end if;
   if split_part(v#>>'{}',':',1)<>v_prefix then raise exception 'Outcome subject mismatch'; end if;
  end loop;
  for v in select value from jsonb_array_elements(e->'reference_ids') loop
   if not exists(select 1 from public.academic_references a where a.id=(v#>>'{}')::uuid and a.verification_status='verified') then raise exception 'Verified reference required'; end if;
  end loop;
  for v in select value from jsonb_array_elements(e->'competency_ids') loop
   if not exists(select 1 from public.exam_competencies c where c.id=(v#>>'{}')::uuid and c.coverage_area_id=(dest->>'coverage_id')::uuid and c.blueprint_subject_id=(dest->>'subject_id')::uuid) then raise exception 'Competency chain mismatch'; end if;
  end loop;
  for v in select value from jsonb_array_elements(snap->'sections') loop
   if jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(v->'heading') is distinct from 'string' or jsonb_typeof(v->'body') is distinct from 'string'
    or length(v->>'heading') not between 3 and 500 or length(v->>'body')>20000
    or exists(select 1 from jsonb_object_keys(v) k where k not in ('heading','body')) then raise exception 'Invalid section'; end if;
  end loop;
  for v in select value from jsonb_array_elements(snap->'key_terms') loop
   if jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(v->'term') is distinct from 'string' or jsonb_typeof(v->'definition') is distinct from 'string'
    or length(v->>'term') not between 3 and 500 or length(v->>'definition')>5000
    or exists(select 1 from jsonb_object_keys(v) k where k not in ('term','definition')) then raise exception 'Invalid key term'; end if;
  end loop;
  for v in select value from jsonb_array_elements(snap->'review_points') loop
   if jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 3 and 500 then raise exception 'Invalid review point'; end if;
  end loop;
  -- Formative material is not approved examination content; reject malformed answer keys.
  for q in select value from jsonb_array_elements(snap->'knowledge_checks') loop
   if jsonb_typeof(q)<>'object' or q->>'type' is distinct from 'multiple_choice' or jsonb_typeof(q->'options') is distinct from 'array' then raise exception 'Invalid formative check'; end if;
   if exists(select 1 from jsonb_object_keys(q) k where k not in ('type','prompt','options','answer','explanation')) then raise exception 'Unknown formative field'; end if;
   if exists(select 1 from jsonb_array_elements(q->'options') opt where jsonb_typeof(opt.value)<>'string' or length(opt.value#>>'{}') not between 1 and 1000) then raise exception 'Invalid options'; end if;
   if jsonb_array_length(q->'options')<>4 or (select count(distinct value) from jsonb_array_elements(q->'options'))<>4
    or not (q->'options' @> jsonb_build_array(q->'answer')) or length(trim(coalesce(q->>'prompt','')))<10
    or length(trim(coalesce(q->>'explanation','')))<10 then raise exception 'Invalid formative answer'; end if;
  end loop;
 end loop;
end $$;
revoke all on function public.validate_academic_import_payload(jsonb) from public,anon,authenticated;
grant execute on function public.validate_academic_import_payload(jsonb) to service_role;

create function public.register_academic_import(p_namespace text,p_version text,p_author uuid,p_payload jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid; v_existing public.academic_import_manifests; v_owner uuid;
begin
 if current_user<>'service_role' then raise exception 'Trusted server required'; end if;
 if coalesce(p_namespace,'') !~ '^[a-z0-9-]{3,80}$' or coalesce(p_version,'') !~ '^[A-Za-z0-9._-]{1,40}$' then raise exception 'Invalid package identity'; end if;
 select synthetic_owner into v_owner from public.learning_content_reviewers where user_id=p_author and scope in ('author','synthetic_author');
 if not found then raise exception 'Author role required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_namespace||':'||p_version,0));
 select * into v_existing from public.academic_import_manifests where namespace=p_namespace and package_version=p_version;
 if found then
  if v_existing.author_id is distinct from p_author or v_existing.payload is distinct from p_payload then raise exception 'Idempotency key payload conflict'; end if;
  return v_existing.id;
 end if;
 perform public.validate_academic_import_payload(p_payload);
 perform set_config('app.academic_import_write','academic_import_manifests',true);
 insert into public.academic_import_manifests(namespace,package_version,author_id,synthetic_owner,payload,payload_sha256)
 values(p_namespace,p_version,p_author,v_owner,p_payload,encode(extensions.digest(p_payload::text,'sha256'),'hex')) returning id into v_id;
 perform set_config('app.academic_import_write','',true);
 return v_id;
end $$;

create function public.decide_academic_import(p_manifest uuid,p_actor uuid,p_kind text,p_hash text,p_comment text) returns void
language plpgsql security invoker set search_path='' as $$
declare m public.academic_import_manifests; v_scope text; old_decision public.academic_import_decisions;
begin
 if current_user<>'service_role' then raise exception 'Trusted server required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_manifest::text,1));
 select * into strict m from public.academic_import_manifests where id=p_manifest;
 if p_hash is distinct from m.payload_sha256 or p_actor=m.author_id then raise exception 'Independent exact-manifest decision required'; end if;
 select scope into v_scope from public.learning_content_reviewers where user_id=p_actor and synthetic_owner is not distinct from m.synthetic_owner;
 if p_kind='curator' then
  if v_scope is null or v_scope not in ('academic','synthetic_reviewer') then raise exception 'Curator role required'; end if;
 elsif p_kind='operator' then
  if v_scope is null or v_scope not in ('publisher','synthetic_publisher') or not exists(select 1 from public.academic_import_decisions where manifest_id=m.id and kind='curator' and actor_id<>p_actor) then raise exception 'Independent operator authorization required'; end if;
 else raise exception 'Invalid decision'; end if;
 select * into old_decision from public.academic_import_decisions where manifest_id=m.id and kind=p_kind;
 if found then
  if old_decision.actor_id=p_actor and old_decision.payload_sha256=p_hash and old_decision.comment=p_comment then return; end if;
  raise exception 'Decision already recorded';
 end if;
 perform set_config('app.academic_import_write','academic_import_decisions',true);
 insert into public.academic_import_decisions(manifest_id,kind,actor_id,payload_sha256,comment) values(m.id,p_kind,p_actor,p_hash,p_comment);
 perform set_config('app.academic_import_write','',true);
end $$;

create function public.execute_academic_import(p_manifest uuid,p_actor uuid,p_hash text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare m public.academic_import_manifests; e jsonb; d jsonb; s jsonb; v_lesson uuid; v_review uuid; v_revision uuid;
 v_hash text; rec public.academic_import_receipts; v_result jsonb:='[]'; v_ref jsonb; v_scope text;
begin
 if current_user<>'service_role' then raise exception 'Trusted server required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_manifest::text,1));
 select * into strict m from public.academic_import_manifests where id=p_manifest;
 select scope into v_scope from public.learning_content_reviewers where user_id=p_actor and synthetic_owner is not distinct from m.synthetic_owner;
 if p_actor is distinct from m.author_id or v_scope is null or v_scope not in ('author','synthetic_author') then raise exception 'Author access required'; end if;
 if p_hash is distinct from m.payload_sha256 or (select count(*) from public.academic_import_decisions where manifest_id=m.id and payload_sha256=p_hash)<>2 then raise exception 'Approved mapping and operator decision required'; end if;
 -- A completed manifest is one atomic unit. Check receipts before predecessor validation on retries.
 if exists(select 1 from public.academic_import_receipts where manifest_id=m.id) then
  if (select count(*) from public.academic_import_receipts where manifest_id=m.id)<>jsonb_array_length(m.payload->'entries') then raise exception 'Incomplete receipt set'; end if;
  return (select jsonb_agg(jsonb_build_object('entry_key',entry_key,'lesson_id',lesson_id,'revision_id',revision_id,'review_id',review_id) order by entry_key) from public.academic_import_receipts where manifest_id=m.id);
 end if;
 -- Serializes import callers, including absent new-lesson rows; existing revision RPC also locks per lesson.
 perform pg_advisory_xact_lock(hashtextextended('academic-import',0));
 for e in select value from jsonb_array_elements(m.payload->'entries') order by value->'destination'->>'lesson_id' loop
  if e->'destination'->>'mode'='new_revision' then
   perform pg_advisory_xact_lock(hashtextextended(e->'destination'->>'lesson_id',0));
   perform 1 from public.learning_lessons where id=(e->'destination'->>'lesson_id')::uuid for update;
  end if;
 end loop;
 perform public.validate_academic_import_payload(m.payload);
 for e in select value from jsonb_array_elements(m.payload->'entries') order by value->>'entry_key' loop
  d:=e->'destination'; s:=e->'snapshot';
  v_hash:=encode(extensions.digest(s::text,'sha256'),'hex');
  if d->>'mode'='new_lesson' then
   if exists(select 1 from public.learning_lessons where module_id=(d->>'module_id')::uuid and slug=d->>'slug') then raise exception 'Existing slug conflict; no silent reuse'; end if;
   if exists(select 1 from public.lesson_revisions r join public.learning_lessons l on l.id=r.lesson_id
     join public.learning_modules lm on lm.id=l.module_id where lm.coverage_area_id=(d->>'coverage_id')::uuid and r.content_snapshot=s)
     then raise exception 'Duplicate area snapshot requires curator reconciliation'; end if;
   insert into public.learning_lessons(module_id,slug,title,introduction,summary,status,verification_status,source_version)
   values((d->>'module_id')::uuid,d->>'slug',s->>'title',s->>'introduction',s->>'summary','draft','draft',1) returning id into v_lesson;
   for v_ref in select value from jsonb_array_elements(e->'reference_ids') loop
    insert into public.lesson_references(lesson_id,reference_id,citation_label) values(v_lesson,(v_ref#>>'{}')::uuid,'Draft import source; academic review pending');
   end loop;
  else v_lesson:=(d->>'lesson_id')::uuid;
  end if;
  if exists(select 1 from public.lesson_revisions where lesson_id=v_lesson and content_snapshot=s) then raise exception 'Duplicate lesson snapshot requires explicit review'; end if;
  v_review:=public.create_lesson_draft_revision(v_lesson,m.author_id,s,'Academic import '||m.namespace||'/'||m.package_version,m.synthetic_owner);
  select revision_id into strict v_revision from public.learning_content_reviews where id=v_review;
  perform set_config('app.academic_import_write','academic_import_receipts',true);
  insert into public.academic_import_receipts(manifest_id,entry_key,lesson_id,revision_id,review_id,actor_id,payload_sha256)
   values(m.id,e->>'entry_key',v_lesson,v_revision,v_review,p_actor,v_hash);
  perform set_config('app.academic_import_write','',true);
  v_result:=v_result||jsonb_build_array(jsonb_build_object('entry_key',e->>'entry_key','lesson_id',v_lesson,'revision_id',v_revision,'review_id',v_review));
 end loop;
 return v_result;
end $$;
grant insert on public.learning_lessons, public.lesson_references to service_role;
revoke all on function public.register_academic_import(text,text,uuid,jsonb), public.decide_academic_import(uuid,uuid,text,text,text), public.execute_academic_import(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.register_academic_import(text,text,uuid,jsonb), public.decide_academic_import(uuid,uuid,text,text,text), public.execute_academic_import(uuid,uuid,text) to service_role;
