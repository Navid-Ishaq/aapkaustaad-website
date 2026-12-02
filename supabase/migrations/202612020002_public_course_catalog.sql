-- Public, read-only course/collection metadata for desktop uploaders.
-- No tests, questions, users, results, access rows or credentials are exposed.
-- Existing table grants and RLS are unchanged.
begin;
create or replace function public.learn_public_course_catalog()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'code', c.code,
    'sections', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'course_id', s.course_id
    ) order by s.name, s.id) from public.learn_sections s where s.course_id = c.id), '[]'::jsonb)
  ) order by c.name, c.id), '[]'::jsonb)
  from public.learn_courses c where c.active is true;
$$;
revoke all on function public.learn_public_course_catalog() from public, anon, authenticated;
grant execute on function public.learn_public_course_catalog() to anon, authenticated;
commit;
