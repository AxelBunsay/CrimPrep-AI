-- Synthetic-only; run only on a verified disposable stack. Everything rolls back.
BEGIN;
CREATE FUNCTION pg_temp.must_fail(q text, expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE failed boolean:=false;
BEGIN
 BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN
  IF position(expected in SQLERRM)=0 THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Expected rejection: %',expected; END IF;
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
 area uuid; subj uuid; module uuid; lesson uuid; revision uuid; ref uuid; comp uuid; snap jsonb; entry jsonb;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 (a,'import-author-'||a||'@example.invalid','{}'),(c,'import-curator-'||c||'@example.invalid','{}'),
 (o,'import-operator-'||o||'@example.invalid','{}'),(u,'import-learner-'||u||'@example.invalid','{}');
 INSERT INTO public.learning_content_reviewers(user_id,scope,synthetic_owner) VALUES
 (a,'synthetic_author',a),(c,'synthetic_reviewer',a),(o,'synthetic_publisher',a);
 SELECT a.id,a.blueprint_subject_id INTO area,subj FROM public.learning_coverage_areas a JOIN public.exam_blueprint_subjects s ON s.id=a.blueprint_subject_id WHERE s.subject_code='criminal_law_jurisprudence' ORDER BY a.id LIMIT 1;
 SELECT id INTO comp FROM public.exam_competencies WHERE coverage_area_id=area ORDER BY id LIMIT 1;
 SELECT id INTO ref FROM public.academic_references WHERE verification_status='verified' ORDER BY id LIMIT 1;
 INSERT INTO public.learning_modules(coverage_area_id,slug,title,sort_order,status) VALUES(area,'synthetic-import-module','Synthetic import module',99,'published') RETURNING id INTO module;
 INSERT INTO public.learning_lessons(module_id,slug,title,introduction,summary,status,verification_status,source_version)
 VALUES(module,'synthetic-existing','Synthetic existing published lesson','Existing introduction','Existing summary','published','verified',1) RETURNING id INTO lesson;
 snap:='{"title":"Synthetic prior snapshot","introduction":"Prior introduction","learning_objectives":["Explain a synthetic concept"],"sections":[],"key_terms":[],"review_points":[],"summary":"Prior summary","knowledge_checks":[]}'::jsonb;
 INSERT INTO public.lesson_revisions(lesson_id,version,content_snapshot,revision_status) VALUES(lesson,1,snap,'published') RETURNING id INTO revision;
 INSERT INTO public.lesson_references VALUES(lesson,ref,'Synthetic fixture source');
 INSERT INTO public.user_lesson_progress(owner_id,lesson_id,progress_percent) VALUES(u,lesson,35);
 PERFORM set_config('import_test.progress',(SELECT to_jsonb(p)::text FROM public.user_lesson_progress p WHERE owner_id=u AND lesson_id=lesson),true);
 PERFORM set_config('import_test.before', (SELECT to_jsonb(l)::text FROM public.learning_lessons l WHERE id=lesson),true);
 PERFORM set_config('import_test.author',a::text,true); PERFORM set_config('import_test.curator',c::text,true);
 PERFORM set_config('import_test.operator',o::text,true);PERFORM set_config('import_test.learner',u::text,true);
 PERFORM set_config('import_test.lesson',lesson::text,true);
 snap:=jsonb_set(snap,'{title}','"Synthetic imported draft"');
 entry:=jsonb_build_object('entry_key','revision','source_sha256',repeat('a',64),'unresolved_decisions','[]'::jsonb,
 'outcomes','["CLJ:1.1@2024"]'::jsonb,'reference_ids',jsonb_build_array(ref),'competency_ids',jsonb_build_array(comp),'snapshot',snap,
 'destination',jsonb_build_object('mode','new_revision','subject_id',subj,'coverage_id',area,'module_id',module,'lesson_id',lesson,'expected_revision_id',revision,'expected_version',1));
 PERFORM set_config('import_test.entry',entry::text,true);
END $$;
SET LOCAL ROLE service_role;
CREATE FUNCTION pg_temp.endorse(mid uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE h text;
BEGIN
 SELECT payload_sha256 INTO h FROM public.academic_import_manifests WHERE id=mid;
 PERFORM public.decide_academic_import(mid,current_setting('import_test.curator')::uuid,'curator',h,'Synthetic mapping review only.');
 PERFORM public.decide_academic_import(mid,current_setting('import_test.operator')::uuid,'operator',h,'Synthetic import authorization only.');
END $$;
DO $$
DECLARE e jsonb:=current_setting('import_test.entry')::jsonb; n jsonb; p jsonb; m uuid; m2 uuid; a uuid:=current_setting('import_test.author')::uuid;
 h text; result jsonb; replay jsonb; before_count integer; before_revs integer; cnt integer;
BEGIN
 n:=jsonb_set(e,'{entry_key}','"new"');
 n:=jsonb_set(n,'{snapshot,title}','"Synthetic new lesson draft"');
 n:=jsonb_set(n,'{destination}',((e->'destination')-array['lesson_id','expected_revision_id','expected_version'])||'{"mode":"new_lesson","slug":"synthetic-import-new"}');
 p:=jsonb_build_object('schema_version',1,'entries',jsonb_build_array(e,n));
 m:=public.register_academic_import('synthetic-import','v1',a,p);
 IF public.register_academic_import('synthetic-import','v1',a,p)<>m THEN RAISE EXCEPTION 'Registration retry duplicated'; END IF;
 SELECT payload_sha256 INTO h FROM public.academic_import_manifests WHERE id=m;
 PERFORM pg_temp.must_fail(format('select public.execute_academic_import(%L,%L,%L)',m,a,h),'Approved mapping');
 PERFORM pg_temp.must_fail(format('select public.decide_academic_import(%L,%L,%L,%L,%L)',m,a,'curator',h,'Self approval must fail'),'Independent exact-manifest');
 PERFORM pg_temp.must_fail(format('select public.decide_academic_import(%L,%L,%L,%L,%L)',m,current_setting('import_test.operator'),'operator',h,'Operator first must fail'),'Independent operator');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','v1',a,jsonb_set(p,'{entries,0,snapshot,title}','"Changed synthetic content"')),'Idempotency key');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','unresolved',a,jsonb_set(p,'{entries,0,unresolved_decisions}','["pending curator"]')),'Unresolved mapping');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','forged',a,jsonb_set(p,'{entries,0,destination,coverage_id}',to_jsonb(gen_random_uuid()))),'Destination chain');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','area',a,jsonb_set(p,'{entries,0,destination,mode}','"new_area"')),'Structural area');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','stale',a,jsonb_set(p,'{entries,0,destination,expected_version}','99')),'Stale or invalid predecessor');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','source',a,jsonb_set(p,'{entries,0,reference_ids}',jsonb_build_array(gen_random_uuid()))),'Verified reference required');
 PERFORM pg_temp.must_fail(format('select public.register_academic_import(%L,%L,%L,%L::jsonb)','synthetic-import','wrong-outcome',a,jsonb_set(p,'{entries,0,outcomes}','["FS:1.1@2024"]')),'Outcome subject mismatch');
 PERFORM pg_temp.endorse(m);
 PERFORM pg_temp.must_fail(format('select public.execute_academic_import(%L,%L,%L)',m,current_setting('import_test.learner'),h),'Author access');
 PERFORM pg_temp.must_fail(format('select public.execute_academic_import(%L,%L,%L)',m,a,repeat('0',64)),'Approved mapping');
 result:=public.execute_academic_import(m,a,h);
 replay:=public.execute_academic_import(m,a,h);
 IF result<>replay OR jsonb_array_length(result)<>2 THEN RAISE EXCEPTION 'Import retry was not identical'; END IF;
 IF (SELECT to_jsonb(l)::text FROM public.learning_lessons l WHERE id=current_setting('import_test.lesson')::uuid) IS DISTINCT FROM current_setting('import_test.before') THEN RAISE EXCEPTION 'Published lesson changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.academic_import_receipts r JOIN public.lesson_revisions v ON v.id=r.revision_id JOIN public.learning_content_reviews w ON w.id=r.review_id WHERE r.manifest_id=m AND (v.revision_status<>'draft' OR w.state<>'draft')) THEN RAISE EXCEPTION 'Imported content not draft'; END IF;
 SELECT count(*) INTO cnt FROM public.lesson_revisions WHERE lesson_id=current_setting('import_test.lesson')::uuid;
 IF cnt<>2 THEN RAISE EXCEPTION 'Unexpected revision allocation'; END IF;
 -- Changed package identity may not duplicate existing draft snapshot.
 m2:=public.register_academic_import('synthetic-import','duplicate-payload',a,jsonb_build_object('schema_version',1,'entries',jsonb_build_array(e)));
 PERFORM pg_temp.endorse(m2);
 PERFORM pg_temp.must_fail(format('select public.execute_academic_import(%L,%L,(select payload_sha256 from public.academic_import_manifests where id=%L))',m2,a,m2),'Duplicate lesson snapshot');
 -- Second new-lesson operation fails only after the first has inserted; entire call must roll back.
 n:=jsonb_set(n,'{destination,slug}','"synthetic-rollback"');
 n:=jsonb_set(n,'{snapshot,title}','"Synthetic rollback-only draft"');
 p:=jsonb_build_object('schema_version',1,'entries',jsonb_build_array(n,jsonb_set(n,'{entry_key}','"second"')));
 m2:=public.register_academic_import('synthetic-import','rollback',a,p); PERFORM pg_temp.endorse(m2);
 SELECT count(*) INTO before_count FROM public.learning_lessons; SELECT count(*) INTO before_revs FROM public.lesson_revisions;
 PERFORM pg_temp.must_fail(format('select public.execute_academic_import(%L,%L,(select payload_sha256 from public.academic_import_manifests where id=%L))',m2,a,m2),'Existing slug conflict');
 IF (SELECT count(*) FROM public.learning_lessons)<>before_count OR (SELECT count(*) FROM public.lesson_revisions)<>before_revs OR EXISTS(SELECT 1 FROM public.academic_import_receipts WHERE manifest_id=m2) THEN RAISE EXCEPTION 'Partial import survived rollback'; END IF;
 PERFORM set_config('import_test.manifest',m::text,true);
 PERFORM set_config('import_test.newlesson',(SELECT lesson_id::text FROM public.academic_import_receipts WHERE manifest_id=m AND entry_key='new'),true);
 RAISE NOTICE 'PASS: success, retries, independent decisions, conflicts, forged mappings, blocked structure, atomic failure, draft state, published preservation';
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('import_test.learner'),true);
DO $$
BEGIN
 PERFORM pg_temp.must_fail('select * from public.academic_import_manifests','permission denied');
 PERFORM pg_temp.must_fail('select * from public.academic_import_receipts','permission denied');
 PERFORM pg_temp.must_fail('select public.execute_academic_import(null,null,null)','permission denied');
 IF EXISTS(SELECT 1 FROM public.learning_lessons WHERE id=current_setting('import_test.newlesson')::uuid) THEN RAISE EXCEPTION 'Draft lesson leaked'; END IF;
 IF EXISTS(SELECT 1 FROM public.lesson_revisions WHERE lesson_id=current_setting('import_test.lesson')::uuid AND revision_status='draft') THEN RAISE EXCEPTION 'Draft revision leaked'; END IF;
 RAISE NOTICE 'PASS: authenticated API privilege denial and learner draft invisibility';
END $$;
RESET ROLE;
DO $$
BEGIN
 PERFORM pg_temp.must_fail('update public.academic_import_receipts set entry_key=entry_key','immutable');
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname like 'academic_import_%' AND NOT c.relrowsecurity) THEN RAISE EXCEPTION 'Import table lacks RLS'; END IF;
 IF (SELECT to_jsonb(p)::text FROM public.user_lesson_progress p WHERE owner_id=current_setting('import_test.learner')::uuid AND lesson_id=current_setting('import_test.lesson')::uuid) IS DISTINCT FROM current_setting('import_test.progress') THEN RAISE EXCEPTION 'Existing progress changed'; END IF;
 RAISE NOTICE 'PASS: receipt immutability, RLS and existing progress preservation';
END $$;
ROLLBACK;
