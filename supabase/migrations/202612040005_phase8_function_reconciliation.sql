-- Phase 8 function reconciliation; Testing mapping: 20261203181041.
-- Already applied to the authorized Testing project; do not reapply there.
-- This local migration is for ordered fresh-database installation only.
-- It replaces three existing function bodies only; it does not change tables,
-- policies, triggers, or the established service-role execution boundary.

create or replace function public.normalize_assessment_text(p_value text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select lower(btrim(regexp_replace(normalize(coalesce(p_value, ''), NFKC), '\s+', ' ', 'g')));
$$;
revoke all on function public.normalize_assessment_text(text) from public, anon, authenticated;

create or replace function public.save_assessment_response(
  p_owner_id uuid,
  p_attempt_id uuid,
  p_attempt_question_id uuid,
  p_response_payload jsonb,
  p_is_flagged boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target public.assessment_attempts%rowtype;
  target_question public.assessment_attempt_questions%rowtype;
  timer public.assessment_timers%rowtype;
  answer_payload jsonb;
  normalized_response jsonb;
  score_result jsonb;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  normalized_response := case
    when p_response_payload = 'null'::jsonb then null
    else p_response_payload
  end;
  if normalized_response is not null and jsonb_typeof(normalized_response) not in ('string', 'array') then
    return jsonb_build_object('ok', false, 'error', 'invalid_response_shape');
  end if;
  select * into target from public.assessment_attempts
  where id = p_attempt_id and owner_id = p_owner_id for update;
  if target.id is null then return jsonb_build_object('ok', false, 'error', 'attempt_not_found'); end if;
  if target.status <> 'in_progress' then return jsonb_build_object('ok', false, 'error', 'attempt_closed'); end if;
  if target.mode_code = 'exam' then
    select * into timer from public.assessment_timers where attempt_id = p_attempt_id and owner_id = p_owner_id;
    if timer.attempt_id is null then return jsonb_build_object('ok', false, 'error', 'timer_missing'); end if;
    if timer.deadline_at <= clock_timestamp() then
      perform public.finalize_assessment_attempt(p_attempt_id, p_owner_id, 'time_expired', true);
      return jsonb_build_object('ok', false, 'error', 'deadline_expired');
    end if;
  end if;

  select * into target_question from public.assessment_attempt_questions
  where id = p_attempt_question_id and attempt_id = p_attempt_id and owner_id = p_owner_id;
  if target_question.id is null then return jsonb_build_object('ok', false, 'error', 'question_not_in_attempt'); end if;
  if jsonb_typeof(normalized_response) = 'array' and target_question.question_type <> 'multiple_response' then
    return jsonb_build_object('ok', false, 'error', 'array_response_only_for_multiple_response');
  end if;
  if normalized_response is not null and target_question.question_type = 'multiple_response'
    and jsonb_typeof(normalized_response) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'multiple_response_requires_array');
  end if;
  if jsonb_typeof(normalized_response) = 'array' and (
    jsonb_array_length(normalized_response) > 8
    or exists (
      select 1 from jsonb_array_elements(normalized_response) item
      where jsonb_typeof(item.value) <> 'string'
        or length(btrim(item.value #>> '{}')) not between 1 and 500
        or public.normalize_assessment_text(item.value #>> '{}') = ''
    )
  ) then
    return jsonb_build_object('ok', false, 'error', 'invalid_multiple_response_items');
  end if;

  if target.mode_code = 'learning' and target_question.question_type <> 'essay' then
    select key.answer_payload into answer_payload from public.assessment_attempt_answer_keys key
    where key.attempt_question_id = target_question.id and key.owner_id = p_owner_id;
    if answer_payload is null then return jsonb_build_object('ok', false, 'error', 'answer_key_missing'); end if;
    score_result := public.score_assessment_objective(target_question.question_type, normalized_response, answer_payload);
  end if;

  insert into public.assessment_responses(attempt_question_id, attempt_id, owner_id, response_payload, is_flagged, saved_at)
  values (p_attempt_question_id, p_attempt_id, p_owner_id, normalized_response, coalesce(p_is_flagged, false), clock_timestamp())
  on conflict (attempt_question_id) do update set
    response_payload = excluded.response_payload, is_flagged = excluded.is_flagged,
    saved_at = clock_timestamp();

  if target.mode_code = 'learning' and target_question.question_type <> 'essay' then
    if not coalesce((score_result->>'answered')::boolean, false) then
      delete from public.assessment_objective_scores
      where attempt_question_id = target_question.id and owner_id = p_owner_id;
      return jsonb_build_object('ok', true, 'mode', 'learning', 'saved', true);
    end if;
    insert into public.assessment_objective_scores (
      attempt_question_id, attempt_id, owner_id, answered, is_correct, earned_points, possible_points,
      revealed_correct_answer, explanation, accepted_alternatives
    ) values (
      target_question.id, p_attempt_id, p_owner_id,
      (score_result->>'answered')::boolean, (score_result->>'isCorrect')::boolean,
      (score_result->>'earnedPoints')::numeric, target_question.possible_points,
      case when score_result->'correctAnswers' is not null and score_result->'correctAnswers' <> 'null'::jsonb
        then score_result->'correctAnswers' else score_result->'correctAnswer' end,
      score_result->>'explanation', coalesce(score_result->'acceptedAlternatives', '[]'::jsonb)
    ) on conflict (attempt_question_id) do update set
      answered = excluded.answered, is_correct = excluded.is_correct, earned_points = excluded.earned_points,
      possible_points = excluded.possible_points, revealed_correct_answer = excluded.revealed_correct_answer,
      explanation = excluded.explanation, accepted_alternatives = excluded.accepted_alternatives,
      scored_at = clock_timestamp();
    return jsonb_build_object('ok', true, 'mode', 'learning', 'feedback', score_result);
  end if;
  return jsonb_build_object('ok', true, 'mode', target.mode_code, 'saved', true);
end;
$$;
revoke all on function public.save_assessment_response(uuid, uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_assessment_response(uuid, uuid, uuid, jsonb, boolean) to service_role;

create or replace function public.save_assessment_essay_evaluation(
  p_owner_id uuid,
  p_attempt_question_id uuid,
  p_score numeric,
  p_feedback text,
  p_rubric_results jsonb,
  p_evaluator_kind text default 'deterministic_mock',
  p_evaluator_model text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  evaluation public.assessment_essay_evaluations%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_score is null or p_score < 0 or p_score > 100 or length(btrim(coalesce(p_feedback, ''))) < 1
    or p_rubric_results is null
    or jsonb_typeof(p_rubric_results) <> 'object'
    or p_evaluator_kind is null
    or p_evaluator_kind not in ('deterministic_mock', 'provider', 'instructor') then
    return jsonb_build_object('ok', false, 'error', 'invalid_evaluation');
  end if;
  -- Serialize essay evaluation and summary refresh for the same attempt.
  perform 1 from public.assessment_attempts a
  join public.assessment_essay_evaluations e on e.attempt_id = a.id and e.owner_id = a.owner_id
  where e.attempt_question_id = p_attempt_question_id and a.owner_id = p_owner_id
  for update of a;
  select e.* into evaluation
  from public.assessment_essay_evaluations e
  join public.assessment_attempts a on a.id = e.attempt_id and a.owner_id = e.owner_id
  join public.assessment_attempt_questions q on q.id = e.attempt_question_id and q.attempt_id = e.attempt_id
  where e.attempt_question_id = p_attempt_question_id and e.owner_id = p_owner_id
    and q.question_type = 'essay' and a.status in ('submitted', 'expired')
  for update of e;
  if evaluation.attempt_question_id is null then return jsonb_build_object('ok', false, 'error', 'evaluation_unavailable'); end if;
  if evaluation.evaluation_status not in ('pending', 'failed') then
    return jsonb_build_object('ok', true, 'alreadyEvaluated', true, 'status', evaluation.evaluation_status);
  end if;
  update public.assessment_essay_evaluations
  set evaluation_status = 'completed', score = p_score, feedback = left(p_feedback, 5000),
      rubric_results = p_rubric_results, evaluator_kind = p_evaluator_kind,
      evaluator_model = nullif(left(coalesce(p_evaluator_model, ''), 120), ''),
      evaluated_at = clock_timestamp(), updated_at = clock_timestamp()
  where attempt_question_id = p_attempt_question_id and owner_id = p_owner_id;
  perform public.refresh_assessment_summary(evaluation.attempt_id, p_owner_id);
  return jsonb_build_object('ok', true, 'status', 'completed');
end;
$$;
revoke all on function public.save_assessment_essay_evaluation(uuid, uuid, numeric, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.save_assessment_essay_evaluation(uuid, uuid, numeric, text, jsonb, text, text) to service_role;
