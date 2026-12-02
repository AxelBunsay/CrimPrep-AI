create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  color text,
  archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint topics_owner_subject foreign key (subject_id) references public.subjects(id)
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  title text not null,
  description text,
  material_type text not null check (material_type in ('pdf', 'text')),
  storage_path text,
  file_name text,
  file_size_bytes bigint,
  mime_type text,
  processing_status text not null default 'draft' check (processing_status in ('draft', 'uploading', 'queued', 'processing', 'ready', 'failed')),
  personal_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.material_sections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete set null,
  title text not null,
  pdf_page_start integer,
  pdf_page_end integer,
  printed_page_start text,
  printed_page_end text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint valid_pdf_range check (pdf_page_start is null or pdf_page_end is null or pdf_page_start <= pdf_page_end),
  constraint positive_pdf_pages check ((pdf_page_start is null or pdf_page_start >= 1) and (pdf_page_end is null or pdf_page_end >= 1))
);

create table if not exists public.material_chunks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  section_id uuid references public.material_sections(id) on delete set null,
  content text not null,
  pdf_page_start integer,
  pdf_page_end integer,
  chunk_index integer not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.review_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'saved', 'completed')),
  format text not null check (format in ('quiz', 'essay', 'mixed')),
  objective_types text[] not null default '{}',
  objective_count integer not null default 0,
  essay_count integer not null default 0,
  difficulty text not null check (difficulty in ('easy', 'intermediate', 'hard', 'mixed')),
  timed boolean not null default false,
  time_limit_minutes integer,
  language text not null check (language in ('english', 'filipino', 'taglish')),
  personal_notes text,
  coverage_summary text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.review_session_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  review_session_id uuid not null references public.review_sessions(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  material_id uuid references public.materials(id) on delete set null,
  section_id uuid references public.material_sections(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  pdf_page_start integer,
  pdf_page_end integer,
  created_at timestamptz not null default timezone('utc', now()),
  constraint valid_source_pdf_range check (pdf_page_start is null or pdf_page_end is null or pdf_page_start <= pdf_page_end)
);

alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.materials enable row level security;
alter table public.material_sections enable row level security;
alter table public.material_chunks enable row level security;
alter table public.review_sessions enable row level security;
alter table public.review_session_sources enable row level security;

revoke all on table public.subjects, public.topics, public.materials, public.material_sections, public.material_chunks, public.review_sessions, public.review_session_sources from public, anon;
grant select, insert, update, delete on table public.subjects, public.topics, public.materials, public.material_sections, public.material_chunks, public.review_sessions, public.review_session_sources to authenticated;

create policy "owner subjects" on public.subjects for all using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "owner topics" on public.topics for all
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.subjects s where s.id = subject_id and s.owner_id = (select auth.uid()))
  );
create policy "owner materials" on public.materials for all
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.subjects s where s.id = subject_id and s.owner_id = (select auth.uid()))
  );
create policy "owner sections" on public.material_sections for all
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
    and (topic_id is null or exists (select 1 from public.topics t where t.id = topic_id and t.owner_id = (select auth.uid())))
  );
create policy "owner chunks" on public.material_chunks for all
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
  );
create policy "owner review sessions" on public.review_sessions for all using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "owner review sources" on public.review_session_sources for all
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.review_sessions r where r.id = review_session_id and r.owner_id = (select auth.uid()))
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.owner_id = (select auth.uid())))
    and (material_id is null or exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())))
    and (section_id is null or exists (select 1 from public.material_sections ms where ms.id = section_id and ms.owner_id = (select auth.uid())))
    and (topic_id is null or exists (select 1 from public.topics t where t.id = topic_id and t.owner_id = (select auth.uid())))
  );

create index if not exists subjects_owner_idx on public.subjects(owner_id);
create index if not exists subjects_archive_idx on public.subjects(owner_id, archived);
create index if not exists topics_subject_idx on public.topics(subject_id);
create index if not exists materials_owner_subject_idx on public.materials(owner_id, subject_id);
create index if not exists sections_material_idx on public.material_sections(material_id);
create index if not exists chunks_material_idx on public.material_chunks(material_id);
create index if not exists review_sessions_owner_idx on public.review_sessions(owner_id, updated_at desc);
create index if not exists review_sources_session_idx on public.review_session_sources(review_session_id);

insert into storage.buckets (id, name, public)
values ('review-materials', 'review-materials', false)
on conflict (id) do nothing;

create policy "owner read review files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'review-materials' and (select auth.uid())::text = (storage.foldername(name))[1]);

create policy "owner upload review files"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'review-materials' and (select auth.uid())::text = (storage.foldername(name))[1]);

create policy "owner update review files"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'review-materials' and (select auth.uid())::text = (storage.foldername(name))[1])
  with check (bucket_id = 'review-materials' and (select auth.uid())::text = (storage.foldername(name))[1]);

create policy "owner delete review files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'review-materials' and (select auth.uid())::text = (storage.foldername(name))[1]);
