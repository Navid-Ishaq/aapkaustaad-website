BEGIN;
ALTER TABLE public.learn_tests ADD COLUMN IF NOT EXISTS link_group uuid;
CREATE INDEX IF NOT EXISTS learn_tests_link_group_idx ON public.learn_tests(link_group) WHERE link_group IS NOT NULL;
ALTER TABLE public.learn_attempts ADD COLUMN IF NOT EXISTS section_at_start uuid;
-- Serialize library writes, including editor saves. Nested writes reuse the transaction lock.
CREATE OR REPLACE FUNCTION public.learn_library_lock() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN PERFORM pg_catalog.pg_advisory_xact_lock(819426, 1); RETURN NULL; END $$;
DROP TRIGGER IF EXISTS learn_library_lock ON public.learn_tests;
CREATE TRIGGER learn_library_lock BEFORE INSERT OR UPDATE OR DELETE ON public.learn_tests FOR EACH STATEMENT EXECUTE FUNCTION public.learn_library_lock();
-- Linked placements keep independent IDs/revisions/settings, but synchronize question content atomically.
CREATE OR REPLACE FUNCTION public.learn_sync_linked_questions() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF pg_trigger_depth()=1 AND NEW.link_group IS NOT NULL AND NEW.questions IS DISTINCT FROM OLD.questions THEN
  UPDATE public.learn_tests SET questions=NEW.questions, edited_by=NEW.edited_by
   WHERE link_group=NEW.link_group AND id<>NEW.id AND questions IS DISTINCT FROM NEW.questions;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS learn_sync_linked_questions ON public.learn_tests;
CREATE TRIGGER learn_sync_linked_questions AFTER UPDATE OF questions ON public.learn_tests FOR EACH ROW EXECUTE FUNCTION public.learn_sync_linked_questions();
-- Prevent stale start requests from attaching attempts to a test that just moved.
CREATE OR REPLACE FUNCTION public.learn_guard_attempt_section() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE current_section uuid;
BEGIN
 SELECT section_id INTO current_section FROM public.learn_tests WHERE id=NEW.test_id FOR SHARE;
 IF NEW.section_at_start IS NOT NULL AND NEW.section_at_start IS DISTINCT FROM current_section THEN RAISE EXCEPTION 'Test moved; reopen library'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS learn_guard_attempt_section ON public.learn_attempts;
CREATE TRIGGER learn_guard_attempt_section BEFORE INSERT ON public.learn_attempts FOR EACH ROW EXECUTE FUNCTION public.learn_guard_attempt_section();
CREATE OR REPLACE FUNCTION public.learn_library_batch(p_source uuid,p_ids uuid[],p_operation text,p_destination uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE t public.learn_tests%ROWTYPE; target_course uuid; grp uuid; affected integer:=0;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(819426,1);
 IF p_operation IS NULL OR p_operation NOT IN ('publish','unpublish','move','copy','share') OR p_source IS NULL OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 100 OR array_position(p_ids,NULL::uuid) IS NOT NULL THEN RAISE EXCEPTION 'Invalid selection'; END IF;
 IF (SELECT count(DISTINCT x) FROM unnest(p_ids) AS u(x))<>cardinality(p_ids) THEN RAISE EXCEPTION 'Duplicate selection'; END IF;
 IF (SELECT count(*) FROM public.learn_tests t0 JOIN public.learn_sections s ON s.id=t0.section_id WHERE t0.id=ANY(p_ids) AND s.course_id=p_source)<>cardinality(p_ids) THEN RAISE EXCEPTION 'Selection changed; reload'; END IF;
 IF p_operation IN ('publish','unpublish') THEN
  UPDATE public.learn_tests SET published=(p_operation='publish') WHERE id=ANY(p_ids);
  GET DIAGNOSTICS affected=ROW_COUNT;
 ELSE
  SELECT s.course_id INTO target_course FROM public.learn_sections s JOIN public.learn_courses c ON c.id=s.course_id WHERE s.id=p_destination AND c.active;
  IF target_course IS NULL OR target_course=p_source THEN RAISE EXCEPTION 'Choose a collection in another active course'; END IF;
  IF EXISTS(SELECT 1 FROM public.learn_tests a JOIN public.learn_tests b ON a.number=b.number WHERE a.id=ANY(p_ids) AND b.section_id=p_destination) OR EXISTS(SELECT number FROM public.learn_tests WHERE id=ANY(p_ids) GROUP BY number HAVING count(*)>1) THEN RAISE EXCEPTION 'Destination test number conflict; nothing changed'; END IF;
  FOR t IN SELECT * FROM public.learn_tests WHERE id=ANY(p_ids) ORDER BY id FOR UPDATE LOOP
   IF p_operation='move' THEN
    IF t.published OR EXISTS(SELECT 1 FROM public.learn_attempts WHERE test_id=t.id) THEN RAISE EXCEPTION 'Move requires unpublished tests without attempts; use Copy or Share'; END IF;
    UPDATE public.learn_tests SET section_id=p_destination WHERE id=t.id;
   ELSE
    grp:=NULL;
    IF p_operation='share' THEN
     grp:=coalesce(t.link_group,gen_random_uuid());
     IF EXISTS(SELECT 1 FROM public.learn_tests a JOIN public.learn_sections s ON s.id=a.section_id WHERE a.link_group=grp AND s.course_id=target_course) THEN RAISE EXCEPTION 'Already linked in destination course'; END IF;
     UPDATE public.learn_tests SET link_group=grp WHERE id=t.id AND link_group IS NULL;
    END IF;
    INSERT INTO public.learn_tests(section_id,number,name,minutes,max_errors,published,questions,link_group) VALUES(p_destination,t.number,t.name,t.minutes,t.max_errors,false,t.questions,grp);
   END IF;
   affected:=affected+1;
  END LOOP;
 END IF;
 RETURN jsonb_build_object('ok',true,'affected',affected);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('ok',false,'error','Destination conflict; nothing changed');
 WHEN raise_exception THEN RETURN jsonb_build_object('ok',false,'error',SQLERRM);
END $$;
REVOKE ALL ON FUNCTION public.learn_library_lock(),public.learn_sync_linked_questions(),public.learn_guard_attempt_section(),public.learn_library_batch(uuid,uuid[],text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.learn_library_lock(),public.learn_sync_linked_questions(),public.learn_guard_attempt_section(),public.learn_library_batch(uuid,uuid[],text,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
