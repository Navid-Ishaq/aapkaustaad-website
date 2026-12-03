BEGIN;
ALTER TABLE public.learn_teaching_templates
 ADD COLUMN IF NOT EXISTS visual_prompt text CHECK (visual_prompt IS NULL OR (length(btrim(visual_prompt)) > 0 AND length(visual_prompt) <= 12000));
NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT column_name, data_type, is_nullable FROM information_schema.columns
WHERE table_schema='public' AND table_name='learn_teaching_templates' AND column_name='visual_prompt';
