-- Backfill profiles for users that existed before the auth-users trigger was active.
-- Idempotent: missing rows are inserted once and existing profile data is preserved.
insert into public.profiles (id, full_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
    'Reviewer'
  ),
  null
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
