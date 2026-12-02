-- Owner-gated Edge Function calls this service-only transactional RPC.
create or replace function public.learn_delete_empty_course(p_course uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  -- Prevent concurrent inserts or moves between the checks and deletion.
  lock table public.learn_courses, public.learn_sections, public.learn_tests,
    public.learn_access, public.learn_groups, public.learn_attempts,
    public.learn_teaching_templates in share row exclusive mode;
  if not exists(select 1 from public.learn_courses where id=p_course and not active) then
    raise exception 'Archive the course first';
  end if;
  if exists(select 1 from public.learn_tests t join public.learn_sections s on s.id=t.section_id where s.course_id=p_course)
    or exists(select 1 from public.learn_access where course_id=p_course)
    or exists(select 1 from public.learn_groups where course_id=p_course)
    or exists(select 1 from public.learn_attempts a join public.learn_sections s on s.id=a.section_at_start where s.course_id=p_course)
    or exists(select 1 from public.learn_teaching_templates where course_id=p_course) then
    raise exception 'Course has related records; deletion blocked';
  end if;
  delete from public.learn_courses where id=p_course and not active;
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.learn_delete_empty_course(uuid) from public, anon, authenticated;
grant execute on function public.learn_delete_empty_course(uuid) to service_role;
