ALTER TABLE public.learn_settings
ADD COLUMN IF NOT EXISTS shuffle_teacher boolean NOT NULL DEFAULT false;
