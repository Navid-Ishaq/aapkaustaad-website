-- Read-only. Run on the explicitly selected project before applying the migration.
begin read only;
select to_regclass('auth.sessions') as auth_sessions,
       to_regclass('public.chat_profiles') as profiles,
       to_regclass('public.chat_admin_audit') as audit,
       to_regprocedure('auth.jwt()') as jwt_helper,
       to_regprocedure('chat_private.can_chat(uuid)') as enrollment_guard,
       to_regprocedure('public.chat_send_message(uuid,text,bigint,boolean)') as message_rpc,
       to_regclass('chat_private.device_policy') as prior_device_migration;
select count(*)=3 as expected_session_columns from information_schema.columns
where table_schema='auth' and table_name='sessions' and column_name in ('id','user_id','created_at');
select md5(regexp_replace(prosrc,'[[:space:]]+','','g'))='9bcffe3c2b89bd1082e3f3bf89a7300a' as audited_enrollment_guard
from pg_proc where oid='chat_private.can_chat(uuid)'::regprocedure;
select pubname from pg_publication where pubname='supabase_realtime';
select schemaname,tablename,policyname,cmd,roles,qual from pg_policies
where (schemaname='public' and (tablename like 'chat\_%' or tablename like 'learn\_%'))
   or (schemaname='storage' and tablename='objects')
order by schemaname,tablename,policyname;
select table_name,grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and (table_name like 'chat\_%' or table_name like 'learn\_%')
  and grantee in ('anon','authenticated','PUBLIC') order by table_name,grantee,privilege_type;
select p.oid::regprocedure as callable_definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef and
 (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute'))
order by 1;
commit;
