-- First Wave. Installing this migration does not open the event or affect login.
-- Explicit one-time activation by the database owner only, after official launch approval:
-- select private.hb_wave_start();
begin;
insert into public.profile_cosmetics
  (slug,name,cosmetic_type,rarity,unlock_method,unlock_label,price_eur_cents,style,is_active)
values
 ('hb_wave_banner','Leviathan des origines','banner','legendary','granted','Première vague · Édition de lancement',null,
  '{"class":"wave-banner","gradient":"linear-gradient(112deg,#061127,#06505b 50%,#b18748 76%,#152639)","accent":"#ffdc95"}',true),
 ('hb_wave_frame','Diadème des marées','frame','legendary','granted','Première vague · Édition de lancement',null,
  '{"class":"wave-frame","accent":"#ffda88","gradient":"linear-gradient(150deg,#fff1bc,#e5af57,#32eadc,#ffda88)"}',true);

-- No public APIs, admin grants or client-writable start date.
create table private.hb_first_wave (
  singleton boolean primary key default true check (singleton),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at = started_at + interval '1440 hours')
);
alter table private.hb_first_wave enable row level security;
revoke all on private.hb_first_wave from public,anon,authenticated,service_role;

create function private.hb_wave_connected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  player uuid;
  t timestamptz := statement_timestamp();
begin
  if not exists(select 1 from private.hb_first_wave where t>=started_at and t<ends_at) then return new; end if;
  if tg_table_schema='auth' and tg_table_name='users' then
    if new.last_sign_in_at is null or new.is_anonymous is true or new.deleted_at is not null then return new; end if;
    if tg_op='UPDATE' and new.last_sign_in_at is not distinct from old.last_sign_in_at then return new; end if;
    player := new.id;
  elsif tg_table_schema='public' and tg_table_name='user_device_presence' then
    player := auth.uid();
    if player is null or new.user_id is distinct from player then return new; end if;
    if not exists (select 1 from auth.users u where u.id=player and not coalesce(u.is_anonymous,false) and u.deleted_at is null) then return new; end if;
  else
    return new;
  end if;
  insert into public.user_cosmetics (user_id,cosmetic_id,source)
    select player,c.id,'granted' from public.profile_cosmetics c
    where c.slug in ('hb_wave_frame','hb_wave_banner') and c.unlock_method='granted' and c.is_active
      and not exists(select 1 from public.user_cosmetics u where u.user_id=player and u.cosmetic_id=c.id)
    on conflict (user_id,cosmetic_id) do nothing;
  return new;
exception when others then
  -- Availability of sign-in takes priority. The next authenticated presence retries.
  raise warning 'First Wave grant failed (%)',sqlstate;
  return new;
end $$;
revoke all on function private.hb_wave_connected() from public,anon,authenticated,service_role;

create function private.hb_wave_start() returns timestamptz
language plpgsql security invoker set search_path = '' as $$
declare
  t timestamptz := clock_timestamp();
begin
  if (select count(*) from public.profile_cosmetics where slug in ('hb_wave_frame','hb_wave_banner')
     and unlock_method='granted' and price_eur_cents is null and is_active) <> 2 then
    raise exception 'First Wave pair missing';
  end if;
  insert into private.hb_first_wave (started_at,ends_at) values (t,t+interval '1440 hours');
  create trigger hb_first_wave_signin after insert or update of last_sign_in_at on auth.users
    for each row when (new.last_sign_in_at is not null) execute function private.hb_wave_connected();
  create trigger hb_first_wave_device after insert or update of last_seen_at on public.user_device_presence
    for each row execute function private.hb_wave_connected();
  return t;
end $$;
revoke all on function private.hb_wave_start() from public,anon,authenticated,service_role;
commit;
