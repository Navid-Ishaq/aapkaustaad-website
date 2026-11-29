BEGIN;
CREATE OR REPLACE FUNCTION public.learn_delete_tests(p_course uuid,p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF p_course IS NULL OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 100 OR array_position(p_ids,NULL::uuid) IS NOT NULL THEN RAISE EXCEPTION 'Invalid test selection'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(819426,1);
 PERFORM id FROM public.learn_tests WHERE id=ANY(p_ids) ORDER BY id FOR UPDATE;
 IF (SELECT count(*) FROM public.learn_tests t JOIN public.learn_sections s ON s.id=t.section_id WHERE s.course_id=p_course AND t.id=ANY(p_ids))<>cardinality(p_ids) THEN RAISE EXCEPTION 'Selected tests do not belong to this course or contain duplicates'; END IF;
 IF EXISTS(SELECT 1 FROM public.learn_tests WHERE id=ANY(p_ids) AND published) THEN RAISE EXCEPTION 'Unpublish selected tests before deleting'; END IF;
 IF EXISTS(SELECT 1 FROM public.learn_attempts WHERE test_id=ANY(p_ids)) THEN RAISE EXCEPTION 'Clear attempt history before deleting selected tests'; END IF;
 DELETE FROM public.learn_tests WHERE id=ANY(p_ids);
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('deleted',n);
END $$;
REVOKE ALL ON FUNCTION public.learn_delete_tests(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.learn_delete_tests(uuid,uuid[]) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
