alter table public.smart_note_pages
  add column if not exists processed_storage_path text,
  add column if not exists recognition_status text not null default 'not_processed'
    check (recognition_status in ('not_processed','processing','completed','failed')),
  add column if not exists recognition_confidence numeric(5,2),
  add column if not exists original_width integer,
  add column if not exists original_height integer,
  add column if not exists last_recognized_at timestamptz;

alter table public.smart_note_processing_jobs
  add column if not exists page_id uuid references public.smart_note_pages(id) on delete set null,
  add column if not exists recognition_confidence numeric(5,2);
