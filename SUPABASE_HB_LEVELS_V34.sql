-- Permanent, non-purchasable cosmetics. Existing inventory and equipped slots stay intact.
insert into public.profile_cosmetics(slug,name,cosmetic_type,rarity,unlock_method,unlock_label,price_eur_cents,style,is_active) values
 ('hb_level_neon','Néon violet','frame','rare','granted','Niveau 5',null,
  '{"class":"lv-neon","accent":"#d396ff","gradient":"linear-gradient(120deg,#690ac7,#ff77ed,#6312eb)"}',true),
 ('hb_level_city','Cyber City','banner','rare','granted','Niveau 10',null,
  '{"class":"lv-city","gradient":"linear-gradient(120deg,#0d1325,#145c74,#ff94af)"}',true),
 ('hb_level_volt','Haute tension','frame','epic','granted','Niveau 20',null,
  '{"class":"lv-volt","accent":"#63efff","gradient":"linear-gradient(130deg,#1d55fd,#7ffaff,#3333df)"}',true),
 ('hb_level_phoenix','Ailes du Phénix','frame','legendary','granted','Niveau 50',null,
  '{"class":"lv-phoenix","accent":"#ffba52","gradient":"linear-gradient(125deg,#ff7435,#ffcf62,#c0240c)"}',true),
 ('hb_level_sun','Renaissance du Phénix','banner','legendary','granted','Niveau 50',null,
  '{"class":"lv-sun","gradient":"linear-gradient(115deg,#231325,#832818,#ec8825)"}',true),
 ('hb_level_dragon','Écailles du Néant','frame','legendary','granted','Niveau 100',null,
  '{"class":"lv-dragon","accent":"#be82ff","gradient":"linear-gradient(165deg,#361855,#b16efe,#0a0320)"}',true),
 ('hb_level_void','Dragon du Néant','banner','legendary','granted','Niveau 100',null,
  '{"class":"lv-void","gradient":"linear-gradient(100deg,#191128,#532c9c,#ad62de)"}',true);

-- Keep a third slot separate from legacy frame and banner clients.
create table hb_play.name_light (
  player uuid primary key references auth.users(id) on delete cascade,
  equipped boolean not null default false
);
alter table hb_play.name_light enable row level security;
revoke all on hb_play.name_light from public,anon,authenticated;

create function hb_play.grant_levels(u uuid) returns void language plpgsql set search_path='' as $$
declare lvl bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('hb-levels-'||u::text,0));
  lvl:=1+hb_play.score(u)/250;
  if lvl<5 then return; end if;
  insert into public.user_cosmetics(user_id,cosmetic_id,source)
  select u,c.id,'granted' from (values
    ('hb_level_neon',5),('hb_level_city',10),('hb_level_volt',20),
    ('hb_level_phoenix',50),('hb_level_sun',50),('hb_level_dragon',100),('hb_level_void',100)
  ) as prize(slug,threshold)
  join public.profile_cosmetics c on c.slug=prize.slug and c.is_active
  where lvl>=prize.threshold on conflict(user_id,cosmetic_id) do nothing;
  if lvl>=30 then insert into hb_play.name_light(player) values (u) on conflict do nothing; end if;
end $$;

create function hb_play.award_level() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform hb_play.grant_levels(new.player);
  return new;
end $$;
create trigger hb_reward_squad after insert on hb_play.rounds for each row when (new.xp>0) execute function hb_play.award_level();
create trigger hb_reward_solo after insert on hb_play.solo for each row execute function hb_play.award_level();

-- Catch up anyone who already reached a tier, including with a combination of XP sources.
do $backfill$
declare u uuid;
begin
  for u in select player from hb_play.solo union select player from hb_play.rounds loop
    perform hb_play.grant_levels(u);
  end loop;
end $backfill$;

create function hb_play.my_light() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_build_object('lightOwned',true,'light',equipped)
     from hb_play.name_light where player=auth.uid() and hb_play.eligible(auth.uid())),
     '{"lightOwned":false,"light":false}'::jsonb)
$$;
create function hb_play.set_light(enabled boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if not hb_play.eligible(me) or enabled is null then raise exception 'not_allowed'; end if;
  update hb_play.name_light set equipped=enabled where player=me;
  if not found then raise exception 'reward_locked'; end if;
  return enabled;
end $$;

-- Reuse the canonical profile gate and its field-level privacy filters.
-- Presence and game are deliberately absent. They use the friend-only v33 RPC.
create function hb_play.player_card(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); card jsonb;
begin
  if not hb_play.eligible(me) or target is null or (target<>me and not hb_play.visible(me,target)) then
    raise exception 'profile_unavailable';
  end if;
  card:=public.get_public_player_profile(target);
  if (card#>>'{profile,user_id}') is distinct from target::text or coalesce((card#>>'{social,blocked_by_me}')::boolean,false)
    then raise exception 'profile_unavailable'; end if;
  return card || jsonb_build_object('badge',jsonb_build_object(
    'level',1+hb_play.score(target)/250,
    'praise',(select count(*) from hb_play.praise where recipient=target),
    'light',exists(select from hb_play.name_light where player=target and equipped)
  ));
end $$;

revoke all on function hb_play.grant_levels(uuid),hb_play.award_level(),hb_play.my_light(),
  hb_play.set_light(boolean),hb_play.player_card(uuid) from public,anon,authenticated;
grant execute on function hb_play.my_light(),hb_play.set_light(boolean),hb_play.player_card(uuid) to authenticated;
create function public.hb_journey_v34() returns jsonb language sql stable security invoker
  set search_path='' as $$select hb_play.journey() || hb_play.my_light()$$;
create function public.hb_name_light_v34(enabled boolean) returns boolean language sql security invoker
  set search_path='' as $$select hb_play.set_light(enabled)$$;
create function public.hb_player_card_v34(p_user_id uuid) returns jsonb language sql stable security invoker
  set search_path='' as $$select hb_play.player_card(p_user_id)$$;
revoke all on function public.hb_journey_v34(),public.hb_name_light_v34(boolean),public.hb_player_card_v34(uuid)
  from public,anon,authenticated;
grant execute on function public.hb_journey_v34(),public.hb_name_light_v34(boolean),public.hb_player_card_v34(uuid) to authenticated;
