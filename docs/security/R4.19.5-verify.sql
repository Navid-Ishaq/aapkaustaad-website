-- Read-only. Immediately after installation, enabled must be false.
begin read only;
select enabled,epoch from chat_private.device_policy where singleton;
select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='chat_private' and c.relname in ('device_policy','device_accounts','student_devices'))
   or (n.nspname='public' and c.relname='student_security_events');
select policyname,permissive,roles from pg_policies
where policyname in ('student_session_profile','student_security_self');
select count(*)=1 as events_published from pg_publication_tables where pubname='supabase_realtime'
  and schemaname='public' and tablename='student_security_events';
select role_name,routine,has_function_privilege(role_name,routine,'execute') as callable
from (values ('anon'),('authenticated'),('service_role')) as roles(role_name)
cross join (values ('public.student_session_claim(uuid,uuid,text,text)'),
                   ('public.student_device_admin(uuid,uuid,text,uuid,bigint)'),
                   ('public.student_session_status(text)'),('public.student_session_logout()')) as funcs(routine);
select coalesce(sum(pg_total_relation_size(oid)),0) as allocated_security_bytes
from pg_class where oid in ('chat_private.device_policy'::regclass,'chat_private.device_accounts'::regclass,
  'chat_private.student_devices'::regclass,'public.student_security_events'::regclass);
commit;
