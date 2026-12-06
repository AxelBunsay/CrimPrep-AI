alter table public.review_sessions
  add column if not exists bloom_level_ids uuid[] not null default '{}'::uuid[],
  add column if not exists bloom_filter_snapshot jsonb not null default '{}'::jsonb;

alter table public.learning_lessons
  add column if not exists cognitive_metadata_status text not null default 'suggested'
    check (cognitive_metadata_status in ('verified','manually_reviewed','suggested','unclassified'));

alter table public.lesson_revisions
  add column if not exists cognitive_metadata_snapshot jsonb not null default '{}'::jsonb;

create index if not exists bloom_attempt_evidence_owner_level_idx
  on public.bloom_attempt_evidence(owner_id,bloom_level_id,scored_at desc);
create index if not exists lesson_cognitive_lesson_idx
  on public.lesson_cognitive_mappings(lesson_id,objective_index);
create index if not exists knowledge_check_cognitive_lesson_idx
  on public.lesson_knowledge_check_mappings(lesson_id,check_index);
create index if not exists competency_pqf_competency_idx
  on public.competency_pqf_mappings(competency_id,pqf_domain_id);

revoke all on table public.review_sessions from public,anon;
grant select,insert,update,delete on table public.review_sessions to authenticated;
