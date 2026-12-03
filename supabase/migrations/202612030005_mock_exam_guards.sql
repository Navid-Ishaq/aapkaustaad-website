BEGIN;
-- R4.19.0: protect fixed mock snapshots and reject untimed/practice attempts.
CREATE OR REPLACE FUNCTION public.learn_mock_snapshot_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE old_mock boolean; new_mock boolean;
BEGIN
 SELECT EXISTS(SELECT 1 FROM public.learn_sections s JOIN public.learn_courses c ON c.id=s.course_id WHERE s.id=OLD.section_id AND c.code='DGT-MOCK') INTO old_mock;
 SELECT EXISTS(SELECT 1 FROM public.learn_sections s JOIN public.learn_courses c ON c.id=s.course_id WHERE s.id=NEW.section_id AND c.code='DGT-MOCK') INTO new_mock;
 IF (old_mock OR new_mock) AND (OLD.section_id IS DISTINCT FROM NEW.section_id OR OLD.number IS DISTINCT FROM NEW.number OR OLD.name IS DISTINCT FROM NEW.name OR OLD.questions IS DISTINCT FROM NEW.questions OR OLD.minutes IS DISTINCT FROM NEW.minutes OR OLD.max_errors IS DISTINCT FROM NEW.max_errors) THEN
  RAISE EXCEPTION 'Fixed mock snapshot: edit the original source or create a controlled new mock version';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.learn_mock_snapshot_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.learn_mock_snapshot_guard() TO service_role;
DROP TRIGGER IF EXISTS learn_mock_snapshot_guard ON public.learn_tests;
CREATE TRIGGER learn_mock_snapshot_guard BEFORE UPDATE ON public.learn_tests FOR EACH ROW EXECUTE FUNCTION public.learn_mock_snapshot_guard();
CREATE OR REPLACE FUNCTION public.learn_mock_attempt_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.learn_tests t JOIN public.learn_sections s ON s.id=t.section_id JOIN public.learn_courses c ON c.id=s.course_id WHERE t.id=NEW.test_id AND c.code='DGT-MOCK') AND (NEW.mode<>'exam' OR NEW.deadline IS NULL) THEN
  RAISE EXCEPTION 'Mock exams require timed exam mode';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.learn_mock_attempt_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.learn_mock_attempt_guard() TO service_role;
DROP TRIGGER IF EXISTS learn_mock_attempt_guard ON public.learn_attempts;
CREATE TRIGGER learn_mock_attempt_guard BEFORE INSERT ON public.learn_attempts FOR EACH ROW EXECUTE FUNCTION public.learn_mock_attempt_guard();
COMMIT;
