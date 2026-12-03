-- R4.18.7C activation. Run ONCE, only after both Edge Functions and frontend are deployed and checked.
-- Approved cohort: 26 existing DGT students. Abort on changed scope or any unfinished DGT exam.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
lock table public.learn_attempts, public.learn_courses, public.learn_sections, public.learn_tests,
  public.learn_access, public.learn_groups, public.chat_memberships, public.chat_classes,
  public.chat_profiles, public.learn_settings, public.learn_student_policy,
  public.learn_dgt_language_backup in share row exclusive mode;

create temporary table r4187c_scope on commit drop as
with eligible_courses as (
 select id from public.learn_courses where active and dgt_language_policy
), direct as (
 select a.user_id,a.course_id,a.enabled and (a.en or a.es) as granted
 from public.learn_access a join eligible_courses c on c.id=a.course_id
), group_grants as (
 select m.user_id,g.course_id,bool_or(g.en or g.es) as granted
 from public.chat_memberships m join public.chat_classes cl on cl.id=m.class_id and not cl.archived
 join public.learn_groups g on g.class_id=m.class_id join eligible_courses c on c.id=g.course_id
 group by m.user_id,g.course_id
), effective as (
 select coalesce(d.user_id,g.user_id) as user_id,coalesce(d.granted,g.granted,false) as granted
 from direct d full join group_grants g on d.user_id=g.user_id and d.course_id=g.course_id
)
select distinct e.user_id from effective e join public.chat_profiles p on p.id=e.user_id and p.role='student'
where e.granted;

do $$
begin
 if not exists(select 1 from public.learn_settings where id=true and not dgt_language_enforced) then
   raise exception 'Activation already performed or settings missing. Stop.'; end if;
 if (select count(*) from public.learn_courses where dgt_language_policy)<>2 or
    (select count(*) from public.learn_courses where dgt_language_policy and active and code in ('DRV-B','001'))<>2 then
   raise exception 'DGT course scope changed. Stop and review.'; end if;
 if (select count(*) from r4187c_scope)<>26 then raise exception 'DGT student count changed from 26. Stop and review.'; end if;
 if exists(select 1 from r4187c_scope s left join public.learn_student_policy p on p.user_id=s.user_id
     where p.user_id is null or p.dgt_language is not null) then
   raise exception 'Missing policy or existing language assignment found. Stop and review.'; end if;
 if exists(select 1 from public.learn_dgt_language_backup) then raise exception 'Existing backup found. Stop.'; end if;
 -- English is the approved migration target: do not activate if a published DGT test lacks it.
 if exists(select 1 from public.learn_tests t join public.learn_sections sec on sec.id=t.section_id
   join public.learn_courses c on c.id=sec.course_id cross join lateral jsonb_array_elements(t.questions) q
   where t.published and c.active and c.dgt_language_policy and
    (nullif(btrim(q->>'en'),'') is null or exists(select 1 from jsonb_array_elements(q->'opts') o where nullif(btrim(o->>1),'') is null))) then
   raise exception 'Published DGT test has incomplete English. Stop and review.'; end if;
 if exists(select 1 from public.learn_attempts a join public.learn_tests t on t.id=a.test_id
   join public.chat_profiles p on p.id=a.user_id and p.role='student'
   where a.mode='exam' and a.finished_at is null and exists(
     select 1 from public.learn_sections s join public.learn_courses c on c.id=s.course_id
     where c.dgt_language_policy and s.id in (t.section_id,a.section_at_start))) then
   raise exception 'An unfinished DGT exam exists. Finish or review it before activation.'; end if;
end $$;
insert into public.learn_dgt_language_backup(user_id,previous_language)
 select p.user_id,p.dgt_language from public.learn_student_policy p join r4187c_scope s on s.user_id=p.user_id;
update public.learn_student_policy p set dgt_language='en' from r4187c_scope s where p.user_id=s.user_id;
update public.learn_settings set dgt_language_enforced=true where id=true;
select count(*) as students_assigned_english from public.learn_student_policy p join r4187c_scope s on s.user_id=p.user_id where p.dgt_language='en';
commit;
select (select count(*) from public.learn_dgt_language_backup) as backed_up_students,
 (select count(*) from public.learn_dgt_language_backup b join public.learn_student_policy p using(user_id) where p.dgt_language='en') as backed_up_students_now_english,
 (select dgt_language_enforced from public.learn_settings where id=true) as enforcement_activated;
