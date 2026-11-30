begin;
alter table public.learn_settings add column if not exists shuffle_options boolean not null default false;
alter table public.learn_settings add column if not exists shuffle_practice boolean not null default true;
alter table public.learn_settings add column if not exists shuffle_exam boolean not null default true;
alter table public.learn_attempts add column if not exists option_order jsonb;
commit;
