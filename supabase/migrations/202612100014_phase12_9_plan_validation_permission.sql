-- The existing study-plan trigger verifies priority subject ownership, even for an empty list.
-- Its security-invoker check requires read permission in the trusted service context.
-- No authenticated/anonymous grant, role attribute, or RLS policy changes.
grant select on public.subjects to service_role;
