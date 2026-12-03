begin;
set local lock_timeout = '5s';
lock table public.learn_attempts in share mode;
lock table public.chat_profiles, public.learn_student_policy in share row exclusive mode;
do $$
begin
 if not exists(select 1 from public.learn_settings where id=true and dgt_language_enforced) then
  raise exception 'DGT policy is not active. Stop.';
 end if;
end $$;
-- Missing legacy policy rows use historical activity, not a new grace period.
insert into public.learn_student_policy(user_id,last_learning_at,dgt_language)
select p.id,greatest(p.created_at,
 coalesce((select max(a.last_activity) from public.learn_access a where a.user_id=p.id),p.created_at),
 coalesce((select max(t.started_at) from public.learn_attempts t where t.user_id=p.id),p.created_at)),'en'
from public.chat_profiles p where p.role='student'
on conflict(user_id) do nothing;
-- Null already means English in the runtime. Preserve all explicit preferences.
update public.learn_student_policy s set dgt_language='en'
from public.chat_profiles p where p.id=s.user_id and p.role='student' and s.dgt_language is null;
commit;
select count(*) as total_students,
 count(*) filter(where s.dgt_language='en') as english,
 count(*) filter(where s.dgt_language='es') as spanish,
 count(*) filter(where s.dgt_language is null) as unassigned
from public.chat_profiles p left join public.learn_student_policy s on s.user_id=p.id
where p.role='student';
