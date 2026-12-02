-- Backfill profiles for users that existed before the auth-users trigger was active.
-- Idempotent: missing rows are inserted once and existing profile data is preserved.
insert into public.profiles (id, full_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data->>'full_name', ''),
    split_part(u.email, '@', 1)
  ),
  null
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
