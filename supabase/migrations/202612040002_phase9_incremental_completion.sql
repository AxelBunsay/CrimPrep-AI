do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.spaced_repetition_items'::regclass
      and conname = 'spaced_repetition_items_id_owner_id_key'
  ) then
    alter table public.spaced_repetition_items
      add constraint spaced_repetition_items_id_owner_id_key unique (id, owner_id);
  end if;
end;
$$;

create table if not exists public.phase9_repetition_cycles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null,
  cycle_key text not null default gen_random_uuid()::text,
  scheduled_due_at timestamptz not null,
  scheduled_interval_index integer not null check (scheduled_interval_index between 0 and 4),
  status text not null default 'authorized'
    check (status in ('authorized', 'completed', 'superseded')),
  outcome text check (outcome in ('again', 'hard', 'good')),
  result_interval_index integer check (result_interval_index between 0 and 4),
  result_due_at timestamptz,
  authorized_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  foreign key (item_id, owner_id)
    references public.spaced_repetition_items(id, owner_id) on delete cascade,
  unique (owner_id, item_id, cycle_key),
  check (
    (
      status = 'authorized'
      and outcome is null
      and result_interval_index is null
      and result_due_at is null
      and completed_at is null
    )
    or (
      status = 'completed'
      and outcome is not null
      and result_interval_index is not null
      and result_due_at is not null
      and completed_at is not null
    )
    or (
      status = 'superseded'
      and result_interval_index is null
      and result_due_at is null
      and completed_at is not null
    )
  )
);

create unique index phase9_repetition_one_authorized_cycle_idx
  on public.phase9_repetition_cycles(owner_id, item_id)
  where status = 'authorized';

alter table public.phase9_repetition_cycles enable row level security;
revoke all on public.phase9_repetition_cycles from public, anon, authenticated;
grant select on public.phase9_repetition_cycles to authenticated;
grant select, insert, update, delete on public.phase9_repetition_cycles to service_role;

create policy "owners read repetition cycles"
  on public.phase9_repetition_cycles for select
  using (owner_id = (select auth.uid()));

create or replace function public.authorize_phase9_repetition(
  p_owner_id uuid,
  p_item_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item public.spaced_repetition_items%rowtype;
  v_cycle public.phase9_repetition_cycles%rowtype;
begin
  if auth.role() is distinct from 'service_role'
    or p_owner_id is null
    or p_item_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;

  perform pg_advisory_xact_lock(hashtext(p_owner_id::text), hashtext(p_item_id::text));
  select item_row.* into v_item
  from public.spaced_repetition_items as item_row
  where item_row.id = p_item_id
    and item_row.owner_id = p_owner_id
    and item_row.completed_at is null
  for update;
  if v_item.id is null then
    return jsonb_build_object('ok', false, 'error', 'repetition_not_owned');
  end if;
  if v_item.due_at > clock_timestamp() then
    return jsonb_build_object('ok', false, 'error', 'repetition_not_due');
  end if;

  update public.phase9_repetition_cycles as cycle_row
  set status = 'superseded',
      completed_at = clock_timestamp()
  where cycle_row.owner_id = p_owner_id
    and cycle_row.item_id = p_item_id
    and cycle_row.status = 'authorized'
    and (
      cycle_row.scheduled_due_at is distinct from v_item.due_at
      or cycle_row.scheduled_interval_index is distinct from v_item.interval_index
    );

  select cycle_row.* into v_cycle
  from public.phase9_repetition_cycles as cycle_row
  where cycle_row.owner_id = p_owner_id
    and cycle_row.item_id = p_item_id
    and cycle_row.status = 'authorized'
    and cycle_row.scheduled_due_at = v_item.due_at
    and cycle_row.scheduled_interval_index = v_item.interval_index
  for update;

  if v_cycle.id is null then
    insert into public.phase9_repetition_cycles (
      owner_id, item_id, scheduled_due_at, scheduled_interval_index
    ) values (
      p_owner_id, p_item_id, v_item.due_at, v_item.interval_index
    )
    returning * into v_cycle;
  end if;

  return jsonb_build_object(
    'ok', true,
    'requestKey', v_cycle.cycle_key,
    'dueAt', v_cycle.scheduled_due_at,
    'intervalIndex', v_cycle.scheduled_interval_index
  );
end;
$$;

create or replace function public.complete_phase9_repetition(
  p_owner_id uuid,
  p_item_id uuid,
  p_outcome text,
  p_request_key text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item public.spaced_repetition_items%rowtype;
  v_request_key text;
  v_cycle public.phase9_repetition_cycles%rowtype;
  v_next_index integer;
  v_next_due timestamptz;
begin
  if auth.role() is distinct from 'service_role'
    or p_owner_id is null
    or p_item_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_outcome is null or p_outcome not in ('again', 'hard', 'good') then
    return jsonb_build_object('ok', false, 'error', 'invalid_repetition_outcome');
  end if;
  v_request_key := nullif(btrim(coalesce(p_request_key, '')), '');
  if v_request_key is null then
    return jsonb_build_object('ok', false, 'error', 'review_cycle_not_authorized');
  end if;

  perform pg_advisory_xact_lock(hashtext(p_owner_id::text), hashtext(p_item_id::text));
  select item_row.* into v_item
  from public.spaced_repetition_items as item_row
  where item_row.id = p_item_id
    and item_row.owner_id = p_owner_id
  for update;
  if v_item.id is null then
    return jsonb_build_object('ok', false, 'error', 'repetition_not_owned');
  end if;

  select cycle_row.* into v_cycle
  from public.phase9_repetition_cycles as cycle_row
  where cycle_row.owner_id = p_owner_id
    and cycle_row.item_id = p_item_id
    and cycle_row.cycle_key = v_request_key
  for update;
  if v_cycle.id is null then
    return jsonb_build_object('ok', false, 'error', 'review_cycle_not_authorized');
  end if;
  if v_cycle.status = 'completed' then
    if v_cycle.outcome = p_outcome then
      return jsonb_build_object(
        'ok', true, 'alreadyApplied', true,
        'intervalIndex', v_cycle.result_interval_index, 'dueAt', v_cycle.result_due_at
      );
    end if;
    return jsonb_build_object(
      'ok', false, 'error', 'conflicting_repetition_outcome',
      'intervalIndex', v_item.interval_index, 'dueAt', v_item.due_at
    );
  end if;
  if v_cycle.status <> 'authorized' then
    return jsonb_build_object('ok', false, 'error', 'review_cycle_not_authorized');
  end if;
  if v_cycle.scheduled_due_at is distinct from v_item.due_at
    or v_cycle.scheduled_interval_index is distinct from v_item.interval_index
    or v_item.due_at > clock_timestamp() then
    update public.phase9_repetition_cycles as cycle_row
    set status = 'superseded',
        completed_at = clock_timestamp()
    where cycle_row.id = v_cycle.id
      and cycle_row.status = 'authorized';
    return jsonb_build_object('ok', false, 'error', 'stale_repetition_cycle');
  end if;

  v_next_index := case
    when p_outcome = 'again' then 0
    when p_outcome = 'hard' then greatest(v_item.interval_index - 1, 0)
    else least(v_item.interval_index + 1, 4)
  end;
  v_next_due := clock_timestamp() + case v_next_index
    when 0 then interval '1 day'
    when 1 then interval '3 days'
    when 2 then interval '7 days'
    when 3 then interval '14 days'
    else interval '30 days'
  end;

  update public.spaced_repetition_items as item_row
  set interval_index = v_next_index,
      due_at = v_next_due,
      completed_at = null,
      last_outcome = p_outcome,
      lapse_count = item_row.lapse_count + case when p_outcome = 'again' then 1 else 0 end,
      updated_at = clock_timestamp()
  where item_row.id = v_item.id
    and item_row.owner_id = p_owner_id;

  update public.phase9_repetition_cycles as cycle_row
  set status = 'completed',
      outcome = p_outcome,
      result_interval_index = v_next_index,
      result_due_at = v_next_due,
      completed_at = clock_timestamp()
  where cycle_row.id = v_cycle.id
    and cycle_row.status = 'authorized';

  return jsonb_build_object(
    'ok', true, 'alreadyApplied', false,
    'intervalIndex', v_next_index, 'dueAt', v_next_due
  );
end;
$$;

create or replace function public.reschedule_phase9_study_day(
  p_owner_id uuid,
  p_plan_date date,
  p_next_date date
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  day public.study_plan_days%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  if p_next_date is null or p_next_date < current_date then
    return jsonb_build_object('ok', false, 'error', 'invalid_study_plan_day');
  end if;

  perform pg_advisory_xact_lock(hashtext(p_owner_id::text), hashtext(p_next_date::text));
  select * into day
  from public.study_plan_days
  where owner_id = p_owner_id and plan_date = p_plan_date
  for update;
  if day.id is null then
    return jsonb_build_object('ok', false, 'error', 'study_plan_day_not_owned');
  end if;

  begin
    update public.study_plan_days
    set plan_date = p_next_date,
        status = 'rescheduled',
        adjusted_by_user = true
    where id = day.id and owner_id = p_owner_id;
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'study_day_collision');
  end;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.refresh_phase9_smart_review(
  p_owner_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  weak_subject record;
  repeat_item record;
  pending_recommendation_count integer := 0;
  weak_reason_active boolean;
begin
  if auth.role() is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok', false, 'error', 'trusted_server_required');
  end if;
  perform pg_advisory_xact_lock(hashtext(p_owner_id::text), hashtext('smart-review'));

  update public.smart_review_recommendations
  set status = 'dismissed'
  where owner_id = p_owner_id
    and status = 'pending'
    and expires_at is not null
    and expires_at < clock_timestamp();

  for weak_subject in
    select distinct on (subject_key)
      subject_key,
      subject_label,
      blueprint_subject_id,
      attempted_count,
      correct_count,
      status,
      calculated_at
    from public.mastery_snapshots
    where owner_id = p_owner_id
    order by subject_key, calculated_at desc
  loop
    weak_reason_active := weak_subject.attempted_count >= 5
      and weak_subject.status in ('low', 'developing');

    if weak_reason_active then
      update public.smart_review_recommendations
      set subject_label = weak_subject.subject_label,
          blueprint_subject_id = weak_subject.blueprint_subject_id,
          difficulty = 'easy',
          priority_score = least(100, 55 + case when weak_subject.status = 'low' then 20 else 10 end),
          reason = 'Prioritized from the latest sustained low or developing objective accuracy snapshot.',
          status = 'pending',
          expires_at = clock_timestamp() + interval '7 days',
          recommended_at = clock_timestamp()
      where owner_id = p_owner_id
        and subject_key = weak_subject.subject_key
        and status <> 'completed';

      if not found then
        insert into public.smart_review_recommendations (
          owner_id, subject_key, subject_label, blueprint_subject_id,
          difficulty, priority_score, reason, status, expires_at
        ) values (
          p_owner_id, weak_subject.subject_key, weak_subject.subject_label,
          weak_subject.blueprint_subject_id, 'easy',
          least(100, 55 + case when weak_subject.status = 'low' then 20 else 10 end),
          'Prioritized from the latest sustained low or developing objective accuracy snapshot.',
          'pending', clock_timestamp() + interval '7 days'
        );
      end if;
    else
      update public.smart_review_recommendations
      set status = 'dismissed'
      where owner_id = p_owner_id
        and subject_key = weak_subject.subject_key
        and status = 'pending'
        and reason like '%latest sustained low or developing%';
    end if;
  end loop;

  for repeat_item in
    select r.id, r.subject_key, r.subject_label, r.due_at
    from public.spaced_repetition_items r
    where r.owner_id = p_owner_id
      and r.completed_at is null
      and r.due_at <= clock_timestamp()
  loop
    update public.smart_review_recommendations
    set subject_label = repeat_item.subject_label,
        difficulty = 'intermediate',
        priority_score = greatest(
          priority_score,
          least(100, 65 + greatest(0,
            extract(epoch from (clock_timestamp() - repeat_item.due_at))::integer / 86400))
        ),
        reason = 'Prioritized because this repetition item is genuinely overdue.',
        status = 'pending',
        expires_at = clock_timestamp() + interval '7 days',
        recommended_at = clock_timestamp()
    where owner_id = p_owner_id
      and subject_key = repeat_item.subject_key
      and status <> 'completed';

    if not found then
      insert into public.smart_review_recommendations (
        owner_id, subject_key, subject_label, difficulty,
        priority_score, reason, status, expires_at
      ) values (
        p_owner_id, repeat_item.subject_key, repeat_item.subject_label,
        'intermediate',
        least(100, 65 + greatest(0,
          extract(epoch from (clock_timestamp() - repeat_item.due_at))::integer / 86400)),
        'Prioritized because this repetition item is genuinely overdue.',
        'pending', clock_timestamp() + interval '7 days'
      );
    end if;
  end loop;

  update public.smart_review_recommendations sr
  set status = 'dismissed'
  where sr.owner_id = p_owner_id
    and sr.status = 'pending'
    and sr.reason like '%genuinely overdue%'
    and not exists (
      select 1
      from public.spaced_repetition_items r
      where r.owner_id = p_owner_id
        and r.subject_key = sr.subject_key
        and r.completed_at is null
        and r.due_at <= clock_timestamp()
    )
    and not exists (
      select 1
      from public.mastery_snapshots m
      where m.owner_id = p_owner_id
        and m.subject_key = sr.subject_key
        and m.status in ('low', 'developing')
        and m.attempted_count >= 5
        and m.calculated_at = (
          select max(m2.calculated_at)
          from public.mastery_snapshots m2
          where m2.owner_id = p_owner_id
            and m2.subject_key = sr.subject_key
        )
    );

  select count(distinct recommendation.id)::integer
  into pending_recommendation_count
  from public.smart_review_recommendations as recommendation
  where recommendation.owner_id = p_owner_id
    and recommendation.status = 'pending'
    and (
      recommendation.expires_at is null
      or recommendation.expires_at > clock_timestamp()
    );

  return jsonb_build_object(
    'ok', true,
    'recommendationCount', pending_recommendation_count,
    'pendingRecommendationCount', pending_recommendation_count
  );
end;
$$;

revoke all on function public.authorize_phase9_repetition(uuid, uuid) from public, anon, authenticated;
revoke all on function public.complete_phase9_repetition(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.reschedule_phase9_study_day(uuid, date, date) from public, anon, authenticated;
revoke all on function public.refresh_phase9_smart_review(uuid) from public, anon, authenticated;
grant execute on function public.authorize_phase9_repetition(uuid, uuid) to service_role;
grant execute on function public.complete_phase9_repetition(uuid, uuid, text, text) to service_role;
grant execute on function public.reschedule_phase9_study_day(uuid, date, date) to service_role;
grant execute on function public.refresh_phase9_smart_review(uuid) to service_role;
