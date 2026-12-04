-- Run only after reviewing and manually applying the local Phase 8 migration to an isolated test database.
-- This file performs read-only assertions inside a rollback-only transaction.
begin;

create temporary table phase8_assertions (
  name text primary key,
  passed boolean not null default true
);

create or replace function pg_temp.assert_true(p_name text, p_condition boolean)
returns void
language plpgsql
security definer
set search_path = pg_temp
as $$
begin
  if p_condition is not true then raise exception 'ASSERTION FAILED: %', p_name; end if;
  insert into phase8_assertions(name) values (p_name) on conflict (name) do update set passed = true;
end;
$$;

select pg_temp.assert_true('all assessment tables have RLS enabled',
  (select count(*) = 11 and bool_and(c.relrowsecurity)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and c.relname in (
    'assessment_modes', 'assessment_attempts', 'assessment_attempt_questions', 'assessment_attempt_answer_keys', 'assessment_responses',
     'assessment_objective_scores', 'assessment_essay_evaluations', 'assessment_timers',
     'assessment_summaries', 'assessment_subject_summaries', 'mistake_review_history'
   )));

select pg_temp.assert_true('authenticated role has no assessment mutation grants',
  not exists (select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name like 'assessment_%'
      and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'DELETE')));
select pg_temp.assert_true('anon role has no assessment table grants',
  not exists (select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name like 'assessment_%' and grantee = 'anon'));
select pg_temp.assert_true('protected generated answers remain unreadable by authenticated role',
  not exists (select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'generated_question_answers'
      and grantee = 'authenticated' and privilege_type = 'SELECT'));
select pg_temp.assert_true('attempt answer-key snapshots remain unreadable by authenticated role',
  not exists (select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'assessment_attempt_answer_keys'
      and grantee = 'authenticated' and privilege_type = 'SELECT'));

select pg_temp.assert_true('mode catalog exposes Learning and Exam only',
  (select count(*) = 2 and bool_and(mode_code in ('learning', 'exam')) from public.assessment_modes));
select pg_temp.assert_true('single-answer scoring is normalized and deterministic',
  public.score_assessment_objective('multiple_choice', '" DOCUMENTED   AUTHORITY "'::jsonb,
    '{"correctAnswer":"Documented authority"}'::jsonb)->>'isCorrect' = 'true');
select pg_temp.assert_true('multiple-response scoring uses exact set equality',
  public.score_assessment_objective('multiple_response', '["b","a"]'::jsonb,
    '{"correctAnswer":"a","correctAnswers":["a","b"]}'::jsonb)->>'isCorrect' = 'true'
  and public.score_assessment_objective('multiple_response', '["a","b","c"]'::jsonb,
    '{"correctAnswer":"a","correctAnswers":["a","b"]}'::jsonb)->>'isCorrect' = 'false');
select pg_temp.assert_true('unanswered objective remains distinct from incorrect',
  public.score_assessment_objective('identification', 'null'::jsonb,
    '{"correctAnswer":"review"}'::jsonb)->>'answered' = 'false'
  and public.score_assessment_objective('identification', 'null'::jsonb,
    '{"correctAnswer":"review"}'::jsonb)->>'isCorrect' is null);
select pg_temp.assert_true('assessment normalization collapses and trims whitespace after NFKC normalization',
  public.normalize_assessment_text(E' \t  CrimPrep \n  AI  ') = 'crimprep ai');
select pg_temp.assert_true('assessment normalization applies Unicode NFKC before lowercasing',
  public.normalize_assessment_text(U&'\FF21\FF22\FF23  E\0301') = U&'abc \00E9');
select pg_temp.assert_true('null, empty, and whitespace-only assessment responses normalize to empty',
  public.normalize_assessment_text(null) = ''
  and public.normalize_assessment_text('') = ''
  and public.normalize_assessment_text(E' \t\n ') = '');
select pg_temp.assert_true('essay results support pending without a score',
  exists (select 1 from pg_constraint where conrelid = 'public.assessment_essay_evaluations'::regclass
    and conname like '%evaluation_status%')
  and exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'assessment_essay_evaluations' and column_name = 'score' and is_nullable = 'YES')
  and exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'assessment_summaries' and column_name = 'essay_unanswered_count'));
select pg_temp.assert_true('assessment mutation functions are security definer',
  (select count(*) = 5 and bool_and(p.prosecdef)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in (
     'start_assessment_attempt', 'save_assessment_response', 'submit_assessment_attempt',
     'save_assessment_essay_evaluation', 'record_mistake_review'
   )));
select pg_temp.assert_true('attempt question snapshots exclude protected fields',
  exists (select 1 from pg_constraint where conrelid = 'public.assessment_attempt_questions'::regclass
    and pg_get_constraintdef(oid) like '%correctAnswer%'));
select pg_temp.assert_true('exam deadlines are stored server-side and timer writes remain service-only',
  exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'assessment_timers' and column_name = 'deadline_at')
  and not exists (select 1 from information_schema.role_table_grants where table_schema = 'public'
    and table_name = 'assessment_timers' and grantee = 'authenticated'
    and privilege_type in ('INSERT', 'UPDATE', 'DELETE')));

select name, passed from phase8_assertions order by name;
rollback;