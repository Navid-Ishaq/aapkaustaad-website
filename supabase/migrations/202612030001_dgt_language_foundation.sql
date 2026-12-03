-- AL-NOOR R4.18.7A — additive, inactive language-policy foundation.
-- Run only on aapkaustaad-student-chat after reviewing the preflight.
-- Existing permissions and attempts remain unchanged. No policy activation here.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Confirm the exact approved DGT course identities before changing schema.
do $$
begin
  if (select count(*) from public.learn_courses
      where active and ((code='DRV-B' and name='DGT-B-Academy')
                     or (code='001' and name='DGT-B-Exam'))) <> 2 then
    raise exception 'R4.18.7A stopped: approved DGT course inventory changed';
  end if;
  if exists(select 1 from information_schema.columns
      where table_schema='public' and table_name='learn_student_policy'
        and column_name='dgt_language') then
    raise exception 'R4.18.7A stopped: dgt_language already exists; inspect before rerunning';
  end if;
end $$;

alter table public.learn_student_policy
  add column dgt_language text,
  add constraint learn_student_policy_dgt_language_check
    check (dgt_language is null or dgt_language in ('en','es'));
comment on column public.learn_student_policy.dgt_language is
  'Account-level DGT language. NULL means not configured. R4.18.7A does not enforce this field.';

-- Existing RLS and table grants are deliberately unchanged.
-- A stable opt-in marker defines future DGT scope independently of display names.
alter table public.learn_courses
  add column dgt_language_policy boolean not null default false;
comment on column public.learn_courses.dgt_language_policy is
  'Marks courses governed by the central DGT language policy. Set explicitly for future DGT courses.';
update public.learn_courses set dgt_language_policy=true
where code in ('DRV-B','001');

-- No student policy rows are seeded or modified in this release.
-- The activation transaction must revalidate current scope and active attempts.
notify pgrst,'reload schema';
commit;

select jsonb_build_object(
 'release','R4.18.7A',
 'marked_courses',(select jsonb_agg(jsonb_build_object('code',code,'name',name) order by code)
                   from public.learn_courses where dgt_language_policy),
 'configured_student_languages',(select count(*) from public.learn_student_policy where dgt_language is not null),
 'enforcement_activated',false
) as foundation_report;
