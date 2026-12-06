create table if not exists public.smart_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  status text not null default 'draft' check (status in ('draft','processing','ready_for_review','approved','archived','deleted')),
  manual_text text not null default '',
  raw_transcription text,
  approved_text text,
  enhanced_text text,
  custom_subject_id uuid references public.subjects(id) on delete set null,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  module_id uuid references public.learning_modules(id) on delete set null,
  lesson_id uuid references public.learning_lessons(id) on delete set null,
  suggested_classification jsonb not null default '{}'::jsonb,
  classification_status text not null default 'unclassified' check (classification_status in ('unclassified','suggested','accepted','rejected','manual')),
  uncertain_terms jsonb not null default '[]'::jsonb,
  search_text text not null default '',
  is_private boolean not null default true,
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now()),
  approved_at timestamptz,
  archived_at timestamptz
);

create table if not exists public.smart_note_pages (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.smart_notes(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  page_order integer not null check (page_order between 1 and 20),
  storage_path text not null,
  original_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  file_size_bytes integer not null check (file_size_bytes between 1 and 10485760),
  sha256 text not null,
  width integer,
  height integer,
  quality_warning text,
  created_at timestamptz not null default timezone('utc',now()),
  unique(owner_id,note_id,page_order),
  unique(owner_id,sha256)
);

create table if not exists public.smart_note_revisions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.smart_notes(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version >= 1),
  revision_type text not null check (revision_type in ('manual','raw_transcription','user_edit','approved','enhanced')),
  text_snapshot text not null,
  revision_note text,
  created_at timestamptz not null default timezone('utc',now()),
  unique(owner_id,note_id,version)
);

create table if not exists public.smart_note_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.smart_notes(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed','cancelled')),
  processor text not null default 'mock' check (processor in ('mock','local','external')),
  mode text not null default 'deterministic_mock' check (mode in ('deterministic_mock','local_ocr','external_vision')),
  consent_confirmed boolean not null default false,
  raw_result text,
  uncertain_terms jsonb not null default '[]'::jsonb,
  recognition_confidence numeric(5,2),
  processed_storage_path text,
  error_message text,
  retry_count integer not null default 0 check (retry_count between 0 and 3),
  duplicate_request_key text,
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now()),
  completed_at timestamptz,
  unique(owner_id,duplicate_request_key)
);

create table if not exists public.smart_note_curriculum_links (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.smart_notes(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  blueprint_subject_id uuid references public.exam_blueprint_subjects(id) on delete set null,
  coverage_area_id uuid references public.learning_coverage_areas(id) on delete set null,
  module_id uuid references public.learning_modules(id) on delete set null,
  lesson_id uuid references public.learning_lessons(id) on delete set null,
  association_status text not null default 'suggested' check (association_status in ('suggested','accepted','rejected','manual')),
  confidence numeric(5,2) check (confidence between 0 and 100),
  created_at timestamptz not null default timezone('utc',now()),
  unique(owner_id,note_id,blueprint_subject_id,coverage_area_id,module_id,lesson_id)
);

alter table public.smart_notes enable row level security;
alter table public.smart_note_pages enable row level security;
alter table public.smart_note_revisions enable row level security;
alter table public.smart_note_processing_jobs enable row level security;
alter table public.smart_note_curriculum_links enable row level security;

create policy "owner smart notes" on public.smart_notes for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "owner smart note pages" on public.smart_note_pages for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "owner smart note revisions" on public.smart_note_revisions for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "owner smart note processing" on public.smart_note_processing_jobs for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "owner smart note links" on public.smart_note_curriculum_links for all
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

revoke all on table public.smart_notes,public.smart_note_pages,public.smart_note_revisions,public.smart_note_processing_jobs,public.smart_note_curriculum_links from public,anon;
grant select,insert,update,delete on table public.smart_notes,public.smart_note_pages,public.smart_note_revisions,public.smart_note_processing_jobs,public.smart_note_curriculum_links to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('smart-notes','smart-notes',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy "owner read smart note files"
  on storage.objects for select to authenticated
  using (bucket_id='smart-notes' and (select auth.uid())::text=(storage.foldername(name))[1]);
create policy "owner upload smart note files"
  on storage.objects for insert to authenticated
  with check (bucket_id='smart-notes' and (select auth.uid())::text=(storage.foldername(name))[1]);
create policy "owner update smart note files"
  on storage.objects for update to authenticated
  using (bucket_id='smart-notes' and (select auth.uid())::text=(storage.foldername(name))[1])
  with check (bucket_id='smart-notes' and (select auth.uid())::text=(storage.foldername(name))[1]);
create policy "owner delete smart note files"
  on storage.objects for delete to authenticated
  using (bucket_id='smart-notes' and (select auth.uid())::text=(storage.foldername(name))[1]);
