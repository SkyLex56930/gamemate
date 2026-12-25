-- Existing HUSHBACK support schema. No ticket, message or user data is rewritten.
begin;
set local lock_timeout = '4s';

-- Require the existing RPC and its existing grants. Do not install a new public endpoint.
do $preflight$
begin
  if to_regprocedure('public.send_support_ticket_message(bigint,text)') is null then
    raise exception 'support_schema_required';
  end if;
  if exists (
    select 1 from public.support_tickets
    where status in ('open', 'in_progress', 'waiting_user')
    group by user_id having count(*) > 1
  ) then
    raise exception 'multiple_active_tickets_review_required';
  end if;
end;
$preflight$;

-- Both new requests and staff reopens must obey the same per-player constraint.
create unique index if not exists support_tickets_one_active_per_player
  on public.support_tickets (user_id)
  where status in ('open', 'in_progress', 'waiting_user');

create or replace function public.send_support_ticket_message(p_ticket_id bigint, p_body text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_ticket public.support_tickets%rowtype;
  v_kind text;
  v_id bigint;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'invalid_body';
  end if;

  -- Serialize replies with resolution/closure. Only authorized users can lock a row.
  select * into v_ticket from public.support_tickets
  where id = p_ticket_id
    and (user_id = v_uid or public.is_admin_role(array['owner','admin','moderator']::text[]))
  for update;
  if not found then raise exception 'ticket_access_denied'; end if;
  if v_ticket.status is null or v_ticket.status not in ('open','in_progress','waiting_user') then
    raise exception 'ticket_closed';
  end if;
  v_kind := case when v_ticket.user_id = v_uid then 'user' else 'staff' end;

  insert into public.support_ticket_messages(ticket_id, sender_id, sender_kind, body)
  values (p_ticket_id, v_uid, v_kind, btrim(p_body))
  returning id into v_id;

  update public.support_tickets
  set updated_at = now(),
      status = case
        when status = 'waiting_user' or (v_kind = 'staff' and status = 'open') then 'in_progress'
        else status
      end
  where id = p_ticket_id;
  return v_id;
end;
$function$;
commit;
