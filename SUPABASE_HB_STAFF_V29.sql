-- Restricted to HUSHBACK platform staff. No new role assignments.
begin;
set local lock_timeout='3s';
-- This helper checks the caller, never an identity supplied by a client.
-- Definer avoids recursively reading the membership policy on the same table.
create function private.hb_can_read_channel(p_channel uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_admin_role() and exists (
   select 1 from public.moderation_channels c
   where c.id=p_channel and (c.is_default or public.is_admin_role(array['owner','admin'])
     or exists (select 1 from public.moderation_channel_members m
                where m.channel_id=c.id and m.user_id=auth.uid()))
 )
$$;
revoke all on function private.hb_can_read_channel(uuid) from public,anon;
grant execute on function private.hb_can_read_channel(uuid) to authenticated;
alter policy moderation_members_read_staff on public.moderation_channel_members
  to authenticated using (private.hb_can_read_channel(channel_id));
alter policy moderation_channels_read_staff on public.moderation_channels
  to authenticated using (private.hb_can_read_channel(id));
alter policy moderation_messages_read_member on public.moderation_messages
  to authenticated using (private.hb_can_read_channel(channel_id));

create table public.hb_staff_meetings(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(btrim(title)) between 2 and 96),
 agenda text not null default '' check(length(agenda)<=2400),
 starts_at timestamptz not null check(isfinite(starts_at)),
 minutes integer not null check(minutes in (15,30,45,60,90,120)),
 meeting_url text check(meeting_url is null or (length(meeting_url)<=1200 and meeting_url ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]]+$')),
 summary text not null default '' check(length(summary)<=4000),
 cancelled boolean not null default false,
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index hb_staff_meetings_start on public.hb_staff_meetings(starts_at desc);
create index hb_staff_meetings_organizer on public.hb_staff_meetings(created_by);
create table public.hb_staff_rsvp(
 meeting_id uuid not null references public.hb_staff_meetings(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 answer text not null check(answer in ('yes','no','maybe')),
 primary key(meeting_id,user_id)
);
create index hb_staff_rsvp_person on public.hb_staff_rsvp(user_id);
create table public.hb_staff_notes(
 id uuid primary key default gen_random_uuid(),
 report_id bigint not null references public.user_reports(id) on delete cascade,
 author_id uuid default auth.uid() references auth.users(id) on delete set null,
 body text not null check(length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index hb_staff_notes_case on public.hb_staff_notes(report_id,created_at desc);
create index hb_staff_notes_author on public.hb_staff_notes(author_id);
alter table public.hb_staff_meetings enable row level security;
alter table public.hb_staff_rsvp enable row level security;
alter table public.hb_staff_notes enable row level security;
revoke all on public.hb_staff_meetings, public.hb_staff_rsvp, public.hb_staff_notes from public,anon,authenticated;
grant select on public.hb_staff_meetings, public.hb_staff_rsvp, public.hb_staff_notes to authenticated;
grant insert(title,agenda,starts_at,minutes,meeting_url), update(title,agenda,starts_at,minutes,meeting_url,cancelled,summary) on public.hb_staff_meetings to authenticated;
grant insert(meeting_id,user_id,answer), update(meeting_id,user_id,answer) on public.hb_staff_rsvp to authenticated;
grant insert(report_id,body) on public.hb_staff_notes to authenticated;

create policy staff_view_meetings on public.hb_staff_meetings for select to authenticated using ((select public.is_admin_role()));
create policy staff_create_meeting on public.hb_staff_meetings for insert to authenticated
 with check (created_by=(select auth.uid()) and (select public.is_admin_role(array['owner','admin'])));
create policy staff_edit_meeting on public.hb_staff_meetings for update to authenticated
 using ((select public.is_admin_role(array['owner','admin']))) with check ((select public.is_admin_role(array['owner','admin'])));
create policy staff_view_rsvp on public.hb_staff_rsvp for select to authenticated using ((select public.is_admin_role()));
create policy staff_reply on public.hb_staff_rsvp for insert to authenticated
 with check (user_id=(select auth.uid()) and (select public.is_admin_role()) and exists(select from public.hb_staff_meetings m where m.id=meeting_id and not m.cancelled));
create policy staff_change_reply on public.hb_staff_rsvp for update to authenticated
 using (user_id=(select auth.uid()) and (select public.is_admin_role()))
 with check(user_id=(select auth.uid()) and (select public.is_admin_role()) and exists(select from public.hb_staff_meetings m where m.id=meeting_id and not m.cancelled));
create policy staff_view_notes on public.hb_staff_notes for select to authenticated using ((select public.is_admin_role()));
create policy staff_add_note on public.hb_staff_notes for insert to authenticated
 with check(author_id=(select auth.uid()) and (select public.is_admin_role()));

-- Never copy links, meeting minutes or private case notes into the audit log.
create function private.hb_meeting_audit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.updated_at:=clock_timestamp();
 insert into public.admin_audit_log(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),case when tg_op='INSERT' then 'create' when new.cancelled and not old.cancelled then 'cancel' else 'update' end,
 'staff_meeting',new.id::text,jsonb_build_object('starts_at',new.starts_at));
 return new;
end $$;
revoke all on function private.hb_meeting_audit() from public,anon,authenticated;
create trigger hb_meeting_audit before insert or update on public.hb_staff_meetings for each row execute function private.hb_meeting_audit();

-- Do not overwrite another moderator's edits from a stale browser tab.
create function public.hb_staff_case(p_id bigint,p_expected timestamptz,p_status text,p_priority text,p_assignee uuid)
 returns void language plpgsql security invoker set search_path='' as $$
begin
 if not public.is_admin_role() then raise exception 'staff_required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hb_case:'||p_id,0));
 if not exists(select from public.user_reports r where r.id=p_id and r.updated_at=p_expected) then
  raise exception 'report_changed';
 end if;
 perform public.admin_update_user_report(p_id,p_status,p_priority,p_assignee);
end $$;
revoke all on function public.hb_staff_case(bigint,timestamptz,text,text,uuid) from public,anon;
grant execute on function public.hb_staff_case(bigint,timestamptz,text,text,uuid) to authenticated;
-- The mobile/Companion decision always refers to the current case target.
create function public.hb_staff_decide(p_id bigint,p_expected timestamptz,p_kind text,p_reason text,p_minutes integer)
 returns bigint language plpgsql security invoker set search_path='' as $$
declare target uuid;
begin
 if not public.is_admin_role() then raise exception 'staff_required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hb_case:'||p_id,0));
 select r.target_user_id into target from public.user_reports r where r.id=p_id and r.updated_at=p_expected and r.status in ('new','in_progress','waiting');
 if target is null then raise exception 'report_changed';end if;
 if target=auth.uid() or exists(select from jsonb_array_elements(public.get_admin_staff_state()->'staff') m where m->>'user_id'=target::text)
 then raise exception 'protected_account';end if;
 if p_kind is null or p_kind not in ('warning','mute','suspension') or
 (p_kind='warning' and p_minutes is not null) or
 (p_kind<>'warning' and (p_minutes is null or p_minutes not in (15,60,1440,10080))) then raise exception 'invalid_decision'; end if;
 return public.apply_moderation_sanction(p_id,target,p_kind,p_reason,p_minutes);
end $$;
revoke all on function public.hb_staff_decide(bigint,timestamptz,text,text,integer) from public,anon;
grant execute on function public.hb_staff_decide(bigint,timestamptz,text,text,integer) to authenticated;
commit;
