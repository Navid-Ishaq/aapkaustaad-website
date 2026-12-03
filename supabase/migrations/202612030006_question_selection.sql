BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
ALTER TABLE public.learn_tests ADD COLUMN active_question_indices integer[];
ALTER TABLE public.learn_attempts ADD COLUMN question_indices integer[];

CREATE FUNCTION public.learn_valid_question_indices(p integer[], n integer)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT cardinality(p)=30 AND array_ndims(p)=1 AND array_lower(p,1)=1
 AND array_position(p,NULL::integer) IS NULL
 AND 0<=ALL(p) AND n>ALL(p)
 AND p=(SELECT array_agg(v ORDER BY v) FROM (SELECT DISTINCT unnest(p) AS v) d)
$$;
ALTER TABLE public.learn_tests ADD CONSTRAINT learn_tests_active_question_indices_valid
 CHECK(active_question_indices IS NULL OR public.learn_valid_question_indices(active_question_indices,jsonb_array_length(questions)) IS TRUE);
ALTER TABLE public.learn_attempts ADD CONSTRAINT learn_attempts_question_indices_valid
 CHECK(question_indices IS NULL OR public.learn_valid_question_indices(question_indices,2147483647) IS TRUE);

CREATE FUNCTION public.learn_guard_attempt_question_indices() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE expected integer[];
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.question_indices IS DISTINCT FROM OLD.question_indices THEN
   RAISE EXCEPTION 'Attempt question selection is immutable';
  END IF;
  RETURN NEW;
 END IF;
 SELECT active_question_indices INTO expected FROM public.learn_tests WHERE id=NEW.test_id FOR SHARE;
 IF NEW.question_indices IS DISTINCT FROM expected THEN
  RAISE EXCEPTION 'Question selection changed; refresh and retry';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.learn_guard_attempt_question_indices() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.learn_guard_attempt_question_indices() TO service_role;
CREATE TRIGGER learn_guard_attempt_question_indices_insert BEFORE INSERT ON public.learn_attempts
 FOR EACH ROW EXECUTE FUNCTION public.learn_guard_attempt_question_indices();
CREATE TRIGGER learn_guard_attempt_question_indices_update BEFORE UPDATE OF question_indices ON public.learn_attempts
 FOR EACH ROW EXECUTE FUNCTION public.learn_guard_attempt_question_indices();
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT count(*) FILTER(WHERE active_question_indices IS NOT NULL) AS normalized_tests FROM public.learn_tests;
