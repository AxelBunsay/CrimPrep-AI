do $$
begin
  update storage.buckets
  set public = false,
      file_size_limit = 20 * 1024 * 1024,
      allowed_mime_types = array['application/pdf']
  where id = 'review-materials';

  if not found then
    raise exception 'Expected private review-materials Storage bucket is missing.';
  end if;
end;
$$;
