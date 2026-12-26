-- Only opaque achievement codes and an optional selected title persist here.
-- No copies of presence, process names, session rosters or individual play times.
create table hb_play.achievements (
  player uuid references auth.users(id) on delete cascade,
  code text not null,
  featured boolean not null default false,
  primary key (player,code)
);
create unique index hb_one_title on hb_play.achievements(player) where featured;
alter table hb_play.achievements enable row level security;
revoke all on hb_play.achievements from public,anon,authenticated;

create function hb_play.milestones(u uuid) returns table(code text, done bigint, goal integer)
language sql stable set search_path='' as $$
  with r as (select count(*) games,count(distinct day) days from hb_play.rounds where player=u),
       p as (select count(*) total,count(*) filter(where kind='team') team,
          count(*) filter(where kind='kind') kindness,count(*) filter(where kind='comms') voice
          from hb_play.praise where recipient=u)
  select m.* from r,p,lateral (values
    ('debut',r.games,1),('regular',r.games,10),('marathon',r.games,50),('rhythm',r.days,7),
    ('salute',p.total,1),('anchor',p.team,5),('heart',p.kindness,5),('signal',p.voice,5)
  ) m(code,done,goal)
$$;

create function hb_play.grant_achievements(u uuid) returns void language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('hb-honours-'||u::text,0));
  insert into hb_play.achievements(player,code)
    select u,m.code from hb_play.milestones(u) m where m.done>=m.goal
    on conflict(player,code) do nothing;
end $$;

create function hb_play.on_achievement() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='rounds' then perform hb_play.grant_achievements(new.player);
  else perform hb_play.grant_achievements(new.recipient); end if;
  return new;
end $$;
create trigger hb_success_round after insert on hb_play.rounds for each row execute function hb_play.on_achievement();
create trigger hb_success_praise after insert on hb_play.praise for each row execute function hb_play.on_achievement();

do $backfill$
declare u uuid;
begin
  for u in select player from hb_play.rounds union select recipient from hb_play.praise loop
    perform hb_play.grant_achievements(u);
  end loop;
end $backfill$;

create function hb_play.pick_title(choice text) returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if not hb_play.eligible(me) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hb-honours-'||me::text,0));
  if choice is not null and not exists(select from hb_play.achievements where player=me and code=choice)
    then raise exception 'title_locked'; end if;
  update hb_play.achievements set featured=false where player=me and featured;
  update hb_play.achievements set featured=true where player=me and code=choice;
  return choice;
end $$;

create function hb_play.honours_card(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare card jsonb;
begin
  -- Same authorisation, block and per-field privacy checks as the existing mini-profile.
  card:=hb_play.player_card(target);
  return card || jsonb_build_object(
    'awards',coalesce((select jsonb_agg(code order by code) from hb_play.achievements where player=target),'[]'::jsonb),
    'title',(select code from hb_play.achievements where player=target and featured));
end $$;
create function hb_play.my_title() returns text language sql stable security definer set search_path='' as $$
  select code from hb_play.achievements where player=auth.uid() and featured and hb_play.eligible(auth.uid())
$$;

-- Rolling calendar days in Paris. Only qualifying completed sessions count, even
-- after the XP cap. For dissolved squads the historical row survives without
-- a game or duration: leave those values unknown, never estimate them.
create function hb_play.report(span integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); today date:=(now() at time zone 'Europe/Paris')::date;
  since date; my_squad uuid; leader uuid; capacity integer; slots integer; result jsonb;
begin
  if not hb_play.eligible(me) or span is null or span not in (7,30,90) then raise exception 'not_allowed'; end if;
  since:=today-span+1;
  select s.id,s.owner_id,s.max_members into my_squad,leader,capacity
    from public.squads s join public.squad_members m on m.squad_id=s.id
    where m.user_id=me and s.status='temporary' order by s.created_at desc limit 1;
  select capacity-count(*) into slots from public.squad_members where squad_id=my_squad;

  with played as materialized (
    select r.session_id,r.ended,r.day,r.xp,g.id as game_id,g.name,
      case when r.ended-s.started_at between interval '10 minutes' and interval '12 hours'
        then floor(extract(epoch from r.ended-s.started_at))::integer end as seconds
    from hb_play.rounds r
    left join public.squad_game_sessions s on s.id=r.session_id
    left join public.games g on g.id=s.game_id
    where r.player=me and r.day between since and today
  ), daily as (
    select day,count(*) as games,sum(seconds) as duration,sum(xp) as xp from played group by day
  ), groups as (
    select game_id,name,count(*) as games,sum(seconds) as duration from played group by game_id,name
  ), shared as (
    select distinct on (b.player) b.player,r.name,r.ended,count(*) over(partition by b.player) as games
    from played r join hb_play.rounds b on b.session_id=r.session_id and b.player<>me
    order by b.player,r.ended desc,r.session_id
  ), mates as (
    select x.player,coalesce(nullif(p.display_name,''),p.username,'Joueur') as nickname,
      p.username,p.avatar_url,x.name as game,x.games,x.ended,
      case
        when exists(select from public.squad_members sm where sm.squad_id=my_squad and sm.user_id=x.player) then 'squad'
        when not exists(select from public.friendships f where f.status='accepted' and
          ((f.requester_id=me and f.addressee_id=x.player) or (f.requester_id=x.player and f.addressee_id=me))) then 'profile'
        when leader<>me or slots<=0 then 'profile'
        when exists(select from public.profile_privacy_settings a where a.user_id=x.player and not a.allow_squad_invites) then 'profile'
        when exists(select from public.squad_invites i where i.squad_id=my_squad and i.recipient_id=x.player and i.status='pending') then 'pending'
        when my_squad is null then 'create' else 'invite'
      end as action
    from shared x join public.profiles p on p.id=x.player
    where hb_play.visible(me,x.player)
    order by x.ended desc,x.player limit 50
  )
  select jsonb_build_object(
    'days',(select jsonb_agg(jsonb_build_object(
      'day',t.d,'games',coalesce(v.games,0),'seconds',coalesce(v.duration,0),
      'xp',coalesce(v.xp,0)+case when z.player is not null then 10 else 0 end) order by t.d)
      from (select since+i d from generate_series(0,span-1) i) t left join daily v on v.day=t.d
      left join hb_play.solo z on z.player=me and z.day=t.d),
    'missing',(select count(*) from played where seconds is null),
    'previous',(select count(*) from hb_play.rounds where player=me and day between since-span and since-1),
    'games',coalesce((select jsonb_agg(g order by g.games desc,g.name) from groups g),'[]'::jsonb),
    'mates',coalesce((select jsonb_agg(m order by m.ended desc,m.player) from mates m),'[]'::jsonb),
    'title',hb_play.my_title(),
    'awards',(select jsonb_object_agg(m.code,jsonb_build_object(
      'value',case when a.player is null then least(m.goal,m.done) else m.goal end,
      'goal',m.goal,'unlocked',a.player is not null))
      from hb_play.milestones(me) m left join hb_play.achievements a on a.code=m.code and a.player=me)
  ) into result;
  return result;
end $$;

revoke all on function hb_play.milestones(uuid),hb_play.grant_achievements(uuid),hb_play.on_achievement(),
  hb_play.pick_title(text),hb_play.my_title(),hb_play.honours_card(uuid),hb_play.report(integer)
  from public,anon,authenticated;
grant execute on function hb_play.pick_title(text),hb_play.my_title(),hb_play.honours_card(uuid),hb_play.report(integer)
  to authenticated;
create function public.hb_stats_v35(span integer) returns jsonb language sql stable security invoker
  set search_path='' as $$select hb_play.report(span)$$;
create function public.hb_title_v35(choice text) returns text language sql security invoker
  set search_path='' as $$select hb_play.pick_title(choice)$$;
create function public.hb_player_card_v35(p_user_id uuid) returns jsonb language sql stable security invoker
  set search_path='' as $$select hb_play.honours_card(p_user_id)$$;
create function public.hb_journey_v35() returns jsonb language sql stable security invoker
  set search_path='' as $$select public.hb_journey_v34() || jsonb_build_object('title',hb_play.my_title())$$;
revoke all on function public.hb_stats_v35(integer),public.hb_title_v35(text),public.hb_player_card_v35(uuid),public.hb_journey_v35()
  from public,anon,authenticated;
grant execute on function public.hb_stats_v35(integer),public.hb_title_v35(text),public.hb_player_card_v35(uuid),public.hb_journey_v35()
  to authenticated;
