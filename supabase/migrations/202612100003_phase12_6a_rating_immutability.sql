-- Published policy definitions and assessment rating results are append-only.
-- Deletion remains available to privileged account/test cleanup workflows.
create or replace function public.guard_rating_policy_definition()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status in ('active', 'retired') then
      raise exception 'Published rating policies cannot be deleted';
    end if;
    return old;
  end if;
  if old.status in ('active', 'retired') and
     (to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status'
      or (new.status is distinct from old.status and not (old.status = 'active' and new.status = 'retired'))) then
    raise exception 'Published rating policy definitions are immutable';
  end if;
  return new;
end $$;

create or replace function public.guard_rating_policy_weights()
returns trigger language plpgsql set search_path = '' as $$
declare target_policy uuid;
begin
  if tg_op <> 'INSERT' and exists (select 1 from public.rating_policies where id = old.policy_id and status in ('active','retired')) then
    raise exception 'Published rating policy weights are immutable';
  end if;
  if tg_op <> 'DELETE' then
    target_policy := new.policy_id;
    if exists (select 1 from public.rating_policies where id = target_policy and status in ('active','retired')) then
      raise exception 'Published rating policy weights are immutable';
    end if;
    return new;
  end if;
  return old;
end $$;

create or replace function public.guard_assessment_rating_snapshot_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Assessment rating snapshots are immutable';
end $$;

revoke all on function public.guard_rating_policy_definition(), public.guard_rating_policy_weights(), public.guard_assessment_rating_snapshot_update() from public, anon, authenticated;
drop trigger if exists guard_rating_policy_definition on public.rating_policies;
create trigger guard_rating_policy_definition before update or delete on public.rating_policies for each row execute function public.guard_rating_policy_definition();
drop trigger if exists guard_rating_policy_weights on public.rating_policy_subject_weights;
create trigger guard_rating_policy_weights before insert or update or delete on public.rating_policy_subject_weights for each row execute function public.guard_rating_policy_weights();
drop trigger if exists guard_assessment_rating_snapshot_update on public.assessment_rating_snapshots;
create trigger guard_assessment_rating_snapshot_update before update on public.assessment_rating_snapshots for each row execute function public.guard_assessment_rating_snapshot_update();

grant select on public.rating_policies, public.rating_policy_subject_weights, public.exam_blueprint_subjects to service_role;
grant select, insert on public.assessment_rating_snapshots to service_role;
-- Defer the attempt reference check so the owner cascade can remove both
-- attempts and snapshots during account deletion; deleting an attempt alone
-- remains blocked while its snapshot exists.
alter table public.assessment_rating_snapshots
  drop constraint assessment_rating_snapshots_attempt_id_owner_id_fkey;
alter table public.assessment_rating_snapshots
  add constraint assessment_rating_snapshots_attempt_id_owner_id_fkey
  foreign key (attempt_id, owner_id) references public.assessment_attempts(id, owner_id)
  on delete no action deferrable initially deferred;
