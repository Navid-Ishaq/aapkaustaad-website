begin;
-- Mr. D: device registration policy only. Never change device_policy.enabled or session_allowed.
do $check$
begin
  if regexp_replace((select prosrc from pg_catalog.pg_proc where oid='public.student_session_claim(uuid,uuid,text,text)'::regprocedure),'[[:space:]]+','','g') is distinct from regexp_replace($baseline$
declare policy chat_private.device_policy; a chat_private.device_accounts; issued timestamptz; chosen smallint;
begin
  select * into strict policy from chat_private.device_policy where singleton for share;
  perform 1 from public.chat_profiles where id=p_student and role='student' and active for update;
  if not found then return 'inactive'; end if;
  if not policy.enabled then return 'off'; end if;
  select created_at into issued from auth.sessions where user_id=p_student and id=p_session;
  if issued is null or issued < policy.epoch then return 'login_required'; end if;
  insert into chat_private.device_accounts(student) values(p_student) on conflict do nothing;
  select * into strict a from chat_private.device_accounts where student=p_student for update;
  select slot into chosen from chat_private.student_devices where student=p_student and fingerprint=p_fingerprint;
  if a.session_id=p_session and a.active_slot=chosen then return 'active'; end if;
  if issued<=a.cutoff or issued<clock_timestamp()-interval '2 minutes' then return 'login_required'; end if;
  if chosen is null then
    select i into chosen from generate_series(1,case when a.allow_second then 2 else 1 end) i
      where not exists(select from chat_private.student_devices d where d.student=p_student and d.slot=i) order by i limit 1;
    if chosen is null then return 'device_limit'; end if;
    insert into chat_private.student_devices(student,slot,fingerprint,description)
      values(p_student,chosen,p_fingerprint,p_description);
  else
    update chat_private.student_devices set last_login=clock_timestamp(),description=p_description where student=p_student and slot=chosen;
  end if;
  update chat_private.device_accounts set session_id=p_session,active_slot=chosen,cutoff=issued where student=p_student;
  perform chat_private.signal_device_change(p_student);
  return 'active';
end $baseline$,'[[:space:]]+','','g') then raise exception 'Unexpected device function baseline: public.student_session_claim(uuid,uuid,text,text)'; end if;
  if regexp_replace((select prosrc from pg_catalog.pg_proc where oid='public.student_device_admin(uuid,uuid,text,uuid,bigint)'::regprocedure),'[[:space:]]+','','g') is distinct from regexp_replace($baseline$
declare a chat_private.device_accounts; chosen smallint; rev bigint; devices jsonb; live boolean;
begin
  perform 1 from public.chat_profiles where id=p_actor and role='admin' and active and not must_change_password;
  if not found then raise exception 'Administrator required'; end if;
  perform 1 from public.chat_profiles where id=p_student and role='student' for update;
  if not found then raise exception 'Student required'; end if;
  select * into a from chat_private.device_accounts where student=p_student for update;
  select coalesce((select revision from public.student_security_events where student=p_student),0) into rev;
  if p_action <> 'list' then
    if p_revision is distinct from rev then raise exception 'Device list changed. Reopen device security.'; end if;
    insert into chat_private.device_accounts(student) values(p_student) on conflict do nothing;
    select slot into chosen from chat_private.student_devices where student=p_student and device_id=p_device;
    case p_action
      when 'enable' then update chat_private.device_accounts set allow_second=true where student=p_student;
      when 'disable' then
        if chosen is null and exists(select from chat_private.student_devices where student=p_student) then raise exception 'Select the browser to keep'; end if;
        delete from chat_private.student_devices where student=p_student and slot<>chosen;
        update chat_private.device_accounts set allow_second=false,
          session_id=case when active_slot=chosen then session_id end,
          active_slot=case when active_slot=chosen then 1 end where student=p_student;
        update chat_private.student_devices set slot=1 where student=p_student and slot=chosen;
      when 'remove' then
        if chosen is null then raise exception 'Browser no longer registered'; end if;
        delete from chat_private.student_devices where student=p_student and slot=chosen;
        update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student and active_slot=chosen;
      when 'reset' then
        delete from chat_private.student_devices where student=p_student;
        update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student;
      when 'logout' then update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student;
      else raise exception 'Unknown device action';
    end case;
    -- Invalidate pending pre-change logins without reviving dormant sessions.
    if p_action in ('remove','disable','reset','logout') then
      update chat_private.device_accounts set cutoff=clock_timestamp() where student=p_student and
        (session_id is null or cutoff >= (select epoch from chat_private.device_policy where singleton));
    end if;
    insert into public.chat_admin_audit(actor_id,action,target) values(p_actor,'device-'||p_action,p_student::text);
    perform chat_private.signal_device_change(p_student);
    rev:=rev+1;
  end if;
  select * into a from chat_private.device_accounts where student=p_student;
  select exists(select from auth.sessions s,chat_private.device_policy p where s.id=a.session_id and s.user_id=p_student and p.enabled and a.cutoff>=p.epoch) into live;
  select coalesce(jsonb_agg(jsonb_build_object('id',device_id,'description',description,'registered',registered_at,'last_login',last_login,
    'active',coalesce(live and slot=a.active_slot,false)) order by slot),'[]'::jsonb) into devices from chat_private.student_devices where student=p_student;
  return jsonb_build_object('allow_second',coalesce(a.allow_second,false),'devices',devices,'revision',rev);
end $baseline$,'[[:space:]]+','','g') then raise exception 'Unexpected device function baseline: public.student_device_admin(uuid,uuid,text,uuid,bigint)'; end if;
end $check$;
alter table chat_private.device_accounts add column unlimited_devices boolean not null default false;
alter table chat_private.device_accounts drop constraint device_accounts_active_slot_check;
alter table chat_private.student_devices drop constraint student_devices_slot_check;
alter table chat_private.device_accounts alter column active_slot type integer;
alter table chat_private.student_devices alter column slot type integer;
alter table chat_private.device_accounts add constraint device_accounts_active_slot_check check(active_slot>0);
alter table chat_private.student_devices add constraint student_devices_slot_check check(slot>0);
create or replace function public.student_session_claim(p_student uuid,p_session uuid,p_fingerprint text,p_description text)
returns text language plpgsql security definer set search_path='' as $$
declare policy chat_private.device_policy; a chat_private.device_accounts; issued timestamptz; chosen integer;
begin
  select * into strict policy from chat_private.device_policy where singleton for share;
  perform 1 from public.chat_profiles where id=p_student and role='student' and active for update;
  if not found then return 'inactive'; end if;
  if not policy.enabled then return 'off'; end if;
  select created_at into issued from auth.sessions where user_id=p_student and id=p_session;
  if issued is null or issued < policy.epoch then return 'login_required'; end if;
  insert into chat_private.device_accounts(student) values(p_student) on conflict do nothing;
  select * into strict a from chat_private.device_accounts where student=p_student for update;
  select slot into chosen from chat_private.student_devices where student=p_student and fingerprint=p_fingerprint;
  if a.session_id=p_session and a.active_slot=chosen then return 'active'; end if;
  if issued<=a.cutoff or issued<clock_timestamp()-interval '2 minutes' then return 'login_required'; end if;
  if chosen is null then
    if not a.unlimited_devices and (select count(*) from chat_private.student_devices where student=p_student) >= (case when a.allow_second then 2 else 1 end) then
      return 'device_limit';
    end if;
    select min(candidate) into chosen from (
      select 1 as candidate union select slot+1 from chat_private.student_devices where student=p_student
    ) candidates where not exists(select 1 from chat_private.student_devices d where d.student=p_student and d.slot=candidate);
    insert into chat_private.student_devices(student,slot,fingerprint,description)
      values(p_student,chosen,p_fingerprint,p_description);
  else
    update chat_private.student_devices set last_login=clock_timestamp(),description=p_description where student=p_student and slot=chosen;
  end if;
  update chat_private.device_accounts set session_id=p_session,active_slot=chosen,cutoff=issued where student=p_student;
  perform chat_private.signal_device_change(p_student);
  return 'active';
end $$;
create or replace function public.student_device_admin(p_actor uuid,p_student uuid,p_action text,p_device uuid default null,p_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a chat_private.device_accounts; chosen integer; rev bigint; devices jsonb; live boolean;
begin
  perform 1 from public.chat_profiles where id=p_actor and role='admin' and active and not must_change_password;
  if not found then raise exception 'Administrator required'; end if;
  perform 1 from public.chat_profiles where id=p_student and role='student' for update;
  if not found then raise exception 'Student required'; end if;
  select * into a from chat_private.device_accounts where student=p_student for update;
  select coalesce((select revision from public.student_security_events where student=p_student),0) into rev;
  if p_action <> 'list' then
    if p_revision is distinct from rev then raise exception 'Device list changed. Reopen device security.'; end if;
    insert into chat_private.device_accounts(student) values(p_student) on conflict do nothing;
    select slot into chosen from chat_private.student_devices where student=p_student and device_id=p_device;
    case p_action
      when 'unlimited' then
        update chat_private.device_accounts set unlimited_devices=true,allow_second=true where student=p_student;
      when 'enable' then
        delete from chat_private.student_devices where student=p_student and slot not in (
          select slot from chat_private.student_devices where student=p_student
          order by (slot is not distinct from a.active_slot) desc,last_login desc,slot limit 2
        );
        update chat_private.device_accounts set allow_second=true,unlimited_devices=false where student=p_student;
      when 'disable' then
        if chosen is null and exists(select from chat_private.student_devices where student=p_student) then raise exception 'Select the browser to keep'; end if;
        delete from chat_private.student_devices where student=p_student and slot<>chosen;
        update chat_private.device_accounts set allow_second=false,unlimited_devices=false,
          session_id=case when active_slot=chosen then session_id end,
          active_slot=case when active_slot=chosen then 1 end where student=p_student;
        update chat_private.student_devices set slot=1 where student=p_student and slot=chosen;
      when 'remove' then
        if chosen is null then raise exception 'Browser no longer registered'; end if;
        delete from chat_private.student_devices where student=p_student and slot=chosen;
        update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student and active_slot=chosen;
      when 'reset' then
        delete from chat_private.student_devices where student=p_student;
        update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student;
      when 'logout' then update chat_private.device_accounts set active_slot=null,session_id=null where student=p_student;
      else raise exception 'Unknown device action';
    end case;
    -- Invalidate pending pre-change logins without reviving dormant sessions.
    if p_action in ('remove','disable','reset','logout') or (p_action='enable' and coalesce(a.unlimited_devices,false)) then
      update chat_private.device_accounts set cutoff=clock_timestamp() where student=p_student and
        (session_id is null or cutoff >= (select epoch from chat_private.device_policy where singleton));
    end if;
    insert into public.chat_admin_audit(actor_id,action,target) values(p_actor,'device-'||p_action,p_student::text);
    perform chat_private.signal_device_change(p_student);
    rev:=rev+1;
  end if;
  select * into a from chat_private.device_accounts where student=p_student;
  select exists(select from auth.sessions s,chat_private.device_policy p where s.id=a.session_id and s.user_id=p_student and p.enabled and a.cutoff>=p.epoch) into live;
  select coalesce(jsonb_agg(jsonb_build_object('id',device_id,'description',description,'registered',registered_at,'last_login',last_login,
    'active',coalesce(live and slot=a.active_slot,false)) order by slot),'[]'::jsonb) into devices from chat_private.student_devices where student=p_student;
  return jsonb_build_object('allow_second',coalesce(a.allow_second,false),'unlimited',coalesce(a.unlimited_devices,false),'devices',devices,'revision',rev);
end $$;
-- Owner-only, all existing student accounts, not the current UI page or search.
-- Each account is locked in ID order, as in the claim/admin functions.
create function public.student_device_bulk(p_actor uuid,p_action text,p_confirmation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; keep_id uuid; rev bigint; n integer:=0;
begin
  if p_actor is distinct from public.chat_owner_id() or not exists(select 1 from public.chat_profiles where id=p_actor and role='admin' and active and not must_change_password) then
    raise exception 'Owner required';
  end if;
  if p_action is null or p_action not in ('disable','unlimited') or p_confirmation is distinct from 'ALL STUDENTS' then raise exception 'Explicit bulk confirmation required'; end if;
  for sid in select id from public.chat_profiles where role='student' order by id for update loop
    select coalesce((select revision from public.student_security_events where student=sid),0) into rev;
    select d.device_id into keep_id from chat_private.student_devices d join chat_private.device_accounts a on a.student=d.student
      where d.student=sid order by (d.slot is not distinct from a.active_slot) desc,d.last_login desc,d.slot limit 1;
    perform public.student_device_admin(p_actor,sid,p_action,keep_id,rev);
    n:=n+1;
  end loop;
  insert into public.chat_admin_audit(actor_id,action,target) values(p_actor,'device-bulk-'||p_action,'all-students:'||n::text);
  return jsonb_build_object('updated',n,'operation',p_action);
end $$;
revoke all on function public.student_device_bulk(uuid,text,text),public.student_session_claim(uuid,uuid,text,text),public.student_device_admin(uuid,uuid,text,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.student_device_bulk(uuid,text,text),public.student_session_claim(uuid,uuid,text,text),public.student_device_admin(uuid,uuid,text,uuid,bigint) to service_role;
notify pgrst,'reload schema';
commit;
