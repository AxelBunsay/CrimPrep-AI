-- Publication validates the competency's subject on the trusted server.
-- This is read-only access to shared curriculum metadata, not a reviewer/learner role grant.
grant select on public.exam_competencies to service_role;
