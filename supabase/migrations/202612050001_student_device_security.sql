begin;
do $$
begin
  if (select md5(regexp_replace(prosrc,'[[:space:]]+','','g')) from pg_proc
      where oid='chat_private.can_chat(uuid)'::regprocedure) is distinct from '9bcffe3c2b89bd1082e3f3bf89a7300a'
  then raise exception 'Chat authorization differs from the audited baseline. Review before migration.'; end if;
end $$;
-- Additive rollout. Changing enabled starts a new authorization epoch.
create table chat_private.device_policy (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  epoch timestamptz not null default clock_timestamp()
);
insert into chat_private.device_policy default values;
create function chat_private.device_epoch() returns trigger language plpgsql set search_path='' as $$
begin
  if new.enabled <> old.enabled then new.epoch := clock_timestamp(); end if;
  return new;
end $$;
create trigger device_epoch before update on chat_private.device_policy
for each row execute function chat_private.device_epoch();

create table chat_private.device_accounts (
  student uuid primary key references public.chat_profiles(id) on delete cascade,
  allow_second boolean not null default false,
  session_id uuid,
  active_slot smallint check(active_slot in (1,2)),
  cutoff timestamptz not null default '-infinity',
  check ((session_id is null) = (active_slot is null))
);
create table chat_private.student_devices (
  student uuid references chat_private.device_accounts(student) on delete cascade,
  slot smallint check(slot in (1,2)),
  device_id uuid not null default gen_random_uuid() unique,
  fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
  description text not null check(length(description) between 1 and 100),
  registered_at timestamptz not null default clock_timestamp(),
  last_login timestamptz not null default clock_timestamp(),
  primary key(student,slot), unique(student,fingerprint)
);
alter table chat_private.device_policy enable row level security;
alter table chat_private.device_accounts enable row level security;
alter table chat_private.student_devices enable row level security;
revoke all on chat_private.device_policy,chat_private.device_accounts,chat_private.student_devices from public,anon,authenticated,service_role;

-- A revision is the only field sent to subscribers. Stale sessions may learn
-- that their own authorization changed, even after losing content access.
create table public.student_security_events (
  student uuid primary key references public.chat_profiles(id) on delete cascade,
  revision bigint not null default 1
);
alter table public.student_security_events enable row level security;
revoke all on public.student_security_events from public,anon,authenticated;
grant select on public.student_security_events to authenticated;
create policy student_security_self on public.student_security_events for select to authenticated using(student=(select auth.uid()));
alter publication supabase_realtime add table public.student_security_events;
create function chat_private.signal_device_change(p_student uuid) returns void language sql set search_path='' as $$
  insert into public.student_security_events(student) values(p_student)
  on conflict(student) do update set revision=public.student_security_events.revision+1;
$$;

create function chat_private.session_allowed() returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select from chat_private.device_policy policy join public.chat_profiles p on p.id=auth.uid()
    where policy.singleton and (not policy.enabled or p.role='admin' or exists (
      select from chat_private.device_accounts a join auth.sessions s on s.id=a.session_id and s.user_id=a.student
      where a.student=p.id and a.session_id=nullif(auth.jwt()->>'session_id','')::uuid and a.cutoff>=policy.epoch
    ))
  );
$$;
create policy student_session_profile on public.chat_profiles as restrictive for select to authenticated
using ((select chat_private.session_allowed()));
-- Preserve the helper OID, existing policies and the verified enrollment predicates.
create or replace function chat_private.can_chat(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select chat_private.session_allowed() and exists(
    select 1 from public.chat_profiles p join public.chat_classes c on c.id=cid
    where p.id=auth.uid() and p.active and not p.must_change_password and not c.archived
    and (p.role='admin' or exists(select 1 from public.chat_memberships m where m.user_id=p.id and m.class_id=cid))
  );
$$;

create function public.student_session_status(p_fingerprint text default null) returns text language sql stable security definer set search_path='' as $$
  select case
    when not exists(select from public.chat_profiles where id=auth.uid() and active) then 'inactive'
    when exists(select from chat_private.device_policy where singleton and not enabled)
      or exists(select from public.chat_profiles where id=auth.uid() and role='admin') then 'off'
    when chat_private.session_allowed() then 'active'
    when p_fingerprint is null then 'login_required'
    when exists(select from chat_private.student_devices where student=auth.uid() and fingerprint=p_fingerprint)
      then case when exists(select from chat_private.device_accounts where student=auth.uid() and session_id is not null) then 'session_ended' else 'signed_out' end
    else 'device_revoked' end;
$$;

-- Only the proof-verifying Edge Function may bind a login. Auth owns both the
-- session ID and creation time. A retired session can never win on replay.
create function public.student_session_claim(p_student uuid,p_session uuid,p_fingerprint text,p_description text)
returns text language plpgsql security definer set search_path='' as $$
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
end $$;

create function public.student_session_logout() returns void language plpgsql security definer set search_path='' as $$
begin
  update chat_private.device_accounts set session_id=null,active_slot=null,cutoff=clock_timestamp()
    where student=auth.uid() and session_id=nullif(auth.jwt()->>'session_id','')::uuid;
  if found then perform chat_private.signal_device_change(auth.uid()); end if;
end $$;

create function public.student_device_admin(p_actor uuid,p_student uuid,p_action text,p_device uuid default null,p_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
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
end $$;
revoke all on function chat_private.device_epoch(),chat_private.signal_device_change(uuid),chat_private.session_allowed(),chat_private.can_chat(uuid),
 public.student_session_status(text),public.student_session_logout(),public.student_session_claim(uuid,uuid,text,text),public.student_device_admin(uuid,uuid,text,uuid,bigint)
 from public,anon,authenticated,service_role;
grant execute on function chat_private.session_allowed(),chat_private.can_chat(uuid),public.student_session_status(text),public.student_session_logout() to authenticated;
grant execute on function public.student_session_claim(uuid,uuid,text,text),public.student_device_admin(uuid,uuid,text,uuid,bigint) to service_role;
notify pgrst,'reload schema';
commit;
