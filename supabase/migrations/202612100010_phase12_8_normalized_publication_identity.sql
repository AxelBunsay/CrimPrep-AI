-- Additional publication constraint; existing generated fingerprints and history stay unchanged.
-- Expression uniqueness serializes conflicting publications, including different Unicode forms.
create function public.question_quality_normalized_identity(q jsonb) returns text
language sql immutable security invoker set search_path='' as $$
 select jsonb_build_array(q->>'type',trim(regexp_replace(lower(normalize(q->>'prompt',NFKC)),'\s+',' ','g')),
 (select coalesce(jsonb_agg(x order by x),'[]'::jsonb) from
 (select trim(regexp_replace(lower(normalize(value,NFKC)),'\s+',' ','g')) x from jsonb_array_elements_text(
 case when jsonb_typeof(q->'options')='array' then q->'options' else '[]'::jsonb end)) o))::text
$$;
revoke all on function public.question_quality_normalized_identity(jsonb) from public,anon,authenticated;
grant execute on function public.question_quality_normalized_identity(jsonb) to service_role;
create unique index question_quality_normalized_published on public.question_quality_versions
 (md5(public.question_quality_normalized_identity(question)),coalesce(test_owner,'00000000-0000-0000-0000-000000000000'::uuid)) where state='published';
