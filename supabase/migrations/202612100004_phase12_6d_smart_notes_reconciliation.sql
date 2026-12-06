-- Preserve instance-A Smart Notes schema while making clean installs reproducible.
-- This migration changes no private rows, grants, policies, or provider settings.
do $preflight$
declare
  expected record;
  actual record;
begin
  for expected in
    select * from (values
      ('smart_note_processing_jobs','processed_storage_path','text',false,null::text),
      ('smart_note_processing_jobs','provider_status','text',false,null::text),
      ('smart_note_pages','crop_height','numeric(7,4)',false,null::text),
      ('smart_note_pages','crop_width','numeric(7,4)',false,null::text),
      ('smart_note_pages','crop_x','numeric(7,4)',false,null::text),
      ('smart_note_pages','crop_y','numeric(7,4)',false,null::text),
      ('smart_note_pages','ocr_raw_text','text',false,null::text),
      ('smart_note_pages','ocr_status','text',true,'''not_requested''::text'),
      ('smart_note_pages','ocr_uncertain_terms','jsonb',true,'''[]''::jsonb'),
      ('smart_note_pages','rotation_degrees','smallint',true,'0'),
      ('smart_notes','external_processing_consent','boolean',true,'false'),
      ('smart_notes','external_processing_consent_at','timestamp with time zone',false,null::text)
    ) as valueset(table_name,column_name,column_type,not_null,default_expression)
  loop
    select format_type(a.atttypid,a.atttypmod) as column_type,a.attnotnull as not_null,
      pg_get_expr(d.adbin,d.adrelid) as default_expression
    into actual
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_class c on c.oid=a.attrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    left join pg_catalog.pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
    where n.nspname='public' and c.relname=expected.table_name
      and a.attname=expected.column_name and a.attnum>0 and not a.attisdropped;
    if found and (actual.column_type is distinct from expected.column_type
      or actual.not_null is distinct from expected.not_null
      or actual.default_expression is distinct from expected.default_expression) then
      raise exception 'Incompatible existing column %.%',expected.table_name,expected.column_name;
    end if;
  end loop;
end $preflight$;

alter table public.smart_note_processing_jobs
  add column if not exists processed_storage_path text,
  add column if not exists provider_status text;

alter table public.smart_note_pages
  add column if not exists crop_height numeric(7,4),
  add column if not exists crop_width numeric(7,4),
  add column if not exists crop_x numeric(7,4),
  add column if not exists crop_y numeric(7,4),
  add column if not exists ocr_raw_text text,
  add column if not exists ocr_status text not null default 'not_requested',
  add column if not exists ocr_uncertain_terms jsonb not null default '[]'::jsonb,
  add column if not exists rotation_degrees smallint not null default 0;

alter table public.smart_notes
  add column if not exists external_processing_consent boolean not null default false,
  add column if not exists external_processing_consent_at timestamptz;

do $constraints$
declare existing_definition text;
begin
  select pg_get_constraintdef(oid) into existing_definition from pg_catalog.pg_constraint
    where conrelid='public.smart_note_pages'::regclass and conname='smart_note_pages_ocr_status_check';
  if found then
    if existing_definition <> 'CHECK ((ocr_status = ANY (ARRAY[''not_requested''::text, ''queued''::text, ''processing''::text, ''completed''::text, ''failed''::text])))' then
      raise exception 'Incompatible existing smart_note_pages_ocr_status_check';
    end if;
  else
    alter table public.smart_note_pages add constraint smart_note_pages_ocr_status_check
      check (ocr_status in ('not_requested','queued','processing','completed','failed'));
  end if;
  select pg_get_constraintdef(oid) into existing_definition from pg_catalog.pg_constraint
    where conrelid='public.smart_note_pages'::regclass and conname='smart_note_pages_rotation_degrees_check';
  if found then
    if existing_definition <> 'CHECK ((rotation_degrees = ANY (ARRAY[0, 90, 180, 270])))' then
      raise exception 'Incompatible existing smart_note_pages_rotation_degrees_check';
    end if;
  else
    alter table public.smart_note_pages add constraint smart_note_pages_rotation_degrees_check
      check (rotation_degrees in (0,90,180,270));
  end if;
end $constraints$;
