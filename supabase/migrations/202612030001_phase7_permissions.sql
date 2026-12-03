grant select (id, full_name, avatar_url, created_at, updated_at)
  on table public.profiles to authenticated;

grant update (full_name, avatar_url)
  on table public.profiles to authenticated;

grant select, delete
  on table public.subjects, public.materials, public.ai_provider_usage
  to service_role;

grant select
  on table public.topics, public.material_sections,
       public.ai_generation_jobs, public.generated_questions
  to service_role;

grant delete
  on table public.material_chunks, public.ai_cache
  to service_role;

grant select (owner_id, material_id)
  on table public.material_chunks to service_role;

grant select (owner_id, job_id)
  on table public.ai_cache to service_role;

grant select, insert, delete
  on table public.review_sessions to service_role;

grant select, update
  on table public.ai_quota_config to service_role;

grant select, insert, update, delete
  on table public.ai_usage_logs to service_role;