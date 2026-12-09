-- Trusted exam selection reads the existing published curriculum through a
-- security-invoker view; no new client grants or write privileges are added.
grant select on public.learning_lessons, public.learning_modules,
 public.learning_coverage_areas, public.lesson_revisions,
 public.lesson_references, public.academic_references to service_role;
