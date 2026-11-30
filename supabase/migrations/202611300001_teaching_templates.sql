-- R4.15: centrally stored, admin-API-only course templates. No question data modified.
create table if not exists public.learn_teaching_templates (
 course_id uuid primary key references public.learn_courses(id) on delete cascade,
 prompt text check (prompt is null or char_length(prompt) between 1 and 12000),
 description text check (description is null or char_length(description) between 1 and 5000),
 updated_at timestamptz not null default now()
);
alter table public.learn_teaching_templates enable row level security;
revoke all on public.learn_teaching_templates from public, anon, authenticated;
grant select, insert, update, delete on public.learn_teaching_templates to service_role;
