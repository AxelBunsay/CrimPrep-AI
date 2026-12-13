-- Read-only, reproducible logical fingerprints for a restored Supabase database.
-- Requires a trusted administrator connection and pgcrypto in the extensions schema.
-- Emits relation names, row counts, and SHA-256 values only; no row values are returned.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL row_security = off;
SET LOCAL standard_conforming_strings = on;

DO $fingerprint$
DECLARE
  relation record;
  statement text;
  row_count bigint;
  row_sha256 text;
BEGIN
  FOR relation IN
    SELECT schemaname, tablename
    FROM pg_catalog.pg_tables
    WHERE schemaname IN ('public', 'auth', 'storage')
    ORDER BY schemaname, tablename
  LOOP
    statement := format(
      'SELECT count(*)::bigint, encode(extensions.digest(convert_to(coalesce(string_agg(to_jsonb(row_value)::text, chr(10) ORDER BY to_jsonb(row_value)::text), ''''), ''UTF8''), ''sha256''), ''hex'') FROM %I.%I AS row_value',
      relation.schemaname,
      relation.tablename
    );
    EXECUTE statement INTO row_count, row_sha256;
    RAISE NOTICE 'ROWFP|%|%|%', relation.schemaname || '.' || relation.tablename, row_count, row_sha256;
  END LOOP;
END
$fingerprint$;

ROLLBACK;
