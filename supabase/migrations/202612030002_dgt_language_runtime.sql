-- R4.18.7C preparation. Run before deploying either Edge Function.
-- Additive; the runtime switch remains OFF. No existing student is normalized here.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.learn_settings add column dgt_language_enforced boolean not null default false;
alter table public.learn_attempts add column dgt_language_at_start text
  check (dgt_language_at_start is null or dgt_language_at_start in ('en','es'));
create table public.learn_dgt_language_backup (
  user_id uuid primary key,
  previous_language text check (previous_language is null or previous_language in ('en','es')),
  backed_up_at timestamptz not null default now()
);
alter table public.learn_dgt_language_backup enable row level security;
revoke all on public.learn_dgt_language_backup from public,anon,authenticated;
grant select,insert on public.learn_dgt_language_backup to service_role;

-- Only the authenticated Edge Functions, using the service role, can call these RPCs.
create function public.learn_dgt_runtime(p_user uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('enforced',s.dgt_language_enforced,
   'language',coalesce(p.dgt_language,'en'),'configured_language',p.dgt_language)
 from public.learn_settings s left join public.learn_student_policy p on p.user_id=p_user
 where s.id=true;
$$;
revoke all on function public.learn_dgt_runtime(uuid) from public,anon,authenticated;
grant execute on function public.learn_dgt_runtime(uuid) to service_role;

-- Check current OR original placement, so moving a test cannot bypass the exam guard.
create function public.learn_dgt_has_active_exam(p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists (
  select 1 from public.learn_attempts a join public.learn_tests t on t.id=a.test_id
  where (p_user is null or a.user_id=p_user) and a.mode='exam' and a.finished_at is null
    and (a.deadline is null or a.deadline>now())
    and exists(select 1 from public.learn_sections sec join public.learn_courses c on c.id=sec.course_id
      where c.dgt_language_policy and sec.id in (t.section_id,a.section_at_start))
    and exists(select 1 from public.chat_profiles p where p.id=a.user_id and p.role='student')
 );
$$;
revoke all on function public.learn_dgt_has_active_exam(uuid) from public,anon,authenticated;
grant execute on function public.learn_dgt_has_active_exam(uuid) to service_role;

create function public.learn_dgt_set_language(p_user uuid,p_expected text,p_language text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare previous text;
begin
  if not exists(select 1 from public.learn_settings where id=true and dgt_language_enforced) then raise exception 'DGT policy activation pending'; end if;
  if p_language is null or p_language not in ('en','es') then raise exception 'Choose English or Spanish'; end if;
  if not exists(select 1 from public.chat_profiles where id=p_user and role='student') then raise exception 'Student required'; end if;
  -- Same ordering as the exam insertion path: attempts table first, then policy row.
  lock table public.learn_attempts in share mode;
  select dgt_language into strict previous from public.learn_student_policy where user_id=p_user for update;
  if previous is distinct from p_expected then raise exception 'Language changed elsewhere. Refresh the directory.'; end if;
  if coalesce(previous,'en') is distinct from p_language and public.learn_dgt_has_active_exam(p_user) then
    raise exception 'Finish the active DGT exam before changing the language.';
  end if;
  update public.learn_student_policy set dgt_language=p_language where user_id=p_user;
  return jsonb_build_object('dgt_language',p_language);
end $$;
revoke all on function public.learn_dgt_set_language(uuid,text,text) from public,anon,authenticated;
grant execute on function public.learn_dgt_set_language(uuid,text,text) to service_role;

-- Validate new exam inserts against the CURRENT central policy at insertion time.
-- Existing attempts are never rewritten. Non-DGT and teacher attempts retain their old path.
create function public.learn_dgt_guard_exam_start()
returns trigger language plpgsql security invoker set search_path='' as $$
declare assigned text;
begin
  if new.mode<>'exam' then return new; end if;
  if not exists(select 1 from public.chat_profiles where id=new.user_id and role='student') then return new; end if;
  if not exists(select 1 from public.learn_settings where id=true and dgt_language_enforced) then return new; end if;
  if not exists(select 1 from public.learn_tests t join public.learn_sections s on s.id=t.section_id
     join public.learn_courses c on c.id=s.course_id where t.id=new.test_id and c.dgt_language_policy) then return new; end if;
  select coalesce(dgt_language,'en') into strict assigned from public.learn_student_policy where user_id=new.user_id for share;
  if new.dgt_language_at_start is distinct from assigned then raise exception 'DGT language changed; reload before starting the exam.'; end if;
  return new;
end $$;
revoke all on function public.learn_dgt_guard_exam_start() from public,anon,authenticated;
grant execute on function public.learn_dgt_guard_exam_start() to service_role;
create trigger learn_dgt_guard_exam_start before insert on public.learn_attempts
for each row execute function public.learn_dgt_guard_exam_start();
notify pgrst,'reload schema';
commit;
select dgt_language_enforced as enforcement_activated from public.learn_settings where id=true;
