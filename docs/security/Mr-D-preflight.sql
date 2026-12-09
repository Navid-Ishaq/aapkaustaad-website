-- Run only against your isolated staging project before migration. Read-only.
select enabled,epoch from chat_private.device_policy where singleton;
select count(*) as student_profiles from public.chat_profiles where role='student';
select count(*) as registered_accounts,count(*) filter(where allow_second) as second_device_accounts from chat_private.device_accounts;
select table_name,column_name,data_type,column_default from information_schema.columns where table_schema='chat_private' and ((table_name='device_accounts' and column_name in ('allow_second','active_slot','unlimited_devices')) or (table_name='student_devices' and column_name='slot')) order by table_name,column_name;
select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid in ('chat_private.device_accounts'::regclass,'chat_private.student_devices'::regclass) and contype='c' order by conname;
select has_function_privilege('authenticated','public.student_session_claim(uuid,uuid,text,text)','execute') as authenticated_claim_must_be_false,has_function_privilege('authenticated','public.student_device_admin(uuid,uuid,text,uuid,bigint)','execute') as authenticated_admin_must_be_false;
