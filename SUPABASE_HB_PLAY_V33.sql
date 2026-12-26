-- New sessions only. The existing game and presence RPCs remain unchanged.
create schema hb_play;
revoke all on schema hb_play from public, anon, authenticated;
alter default privileges in schema hb_play revoke execute on functions from public;

create table hb_play.starters (
  session_id uuid references public.squad_game_sessions(id) on delete cascade,
  player uuid references auth.users(id) on delete cascade,
  primary key (session_id, player)
);
create index hb_starters_player on hb_play.starters(player);

-- Earned XP survives squad dissolution. No game name or detected program is recorded here.
create table hb_play.rounds (
  player uuid references auth.users(id) on delete cascade,
  session_id uuid not null,
  ended timestamptz not null,
  day date not null,
  xp integer not null check (xp between 0 and 175),
  primary key (player, session_id)
);
create index hb_rounds_session on hb_play.rounds(session_id, player);
create index hb_rounds_day on hb_play.rounds(player, day desc);
create index hb_rounds_end on hb_play.rounds(player, ended desc);

create table hb_play.solo (
  player uuid references auth.users(id) on delete cascade,
  day date not null,
  primary key (player,day)
);
create table hb_play.praise (
  sender uuid references auth.users(id) on delete cascade,
  recipient uuid references auth.users(id) on delete cascade,
  session_id uuid not null,
  kind text not null check(kind in ('team','kind','comms')),
  sent timestamptz not null default now(),
  primary key(sender,recipient,session_id),
  check (sender<>recipient)
);
create index hb_praise_received on hb_play.praise(recipient,kind);
create index hb_praise_rate on hb_play.praise(sender,recipient,sent desc);

-- A single short-lived status per account. The game is NULL for a private bonus.
create table hb_play.live (
  player uuid primary key references auth.users(id) on delete cascade,
  token uuid not null,
  game bigint references public.games(id) on delete set null,
  shared_since timestamptz,
  solo_since timestamptz,
  beat timestamptz not null
);
create index hb_live_beat on hb_play.live(beat);
create index hb_live_game on hb_play.live(game) where game is not null;
alter table hb_play.starters enable row level security;
alter table hb_play.rounds enable row level security;
alter table hb_play.praise enable row level security;
alter table hb_play.solo enable row level security;
alter table hb_play.live enable row level security;
revoke all on all tables in schema hb_play from public,anon,authenticated;

create function hb_play.eligible(u uuid) returns boolean language sql stable set search_path='' as $$
  select u is not null and not exists(
    select 1 from public.moderation_sanctions s where s.user_id=u and s.is_active
      and s.sanction_type in ('suspension','ban') and s.starts_at<=now()
      and (s.ends_at is null or s.ends_at>now()) and s.revoked_at is null)
$$;
create function hb_play.visible(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
  select a<>b and hb_play.eligible(b) and not exists(
    select 1 from public.user_blocks u where (u.blocker_id=a and u.blocked_id=b) or (u.blocker_id=b and u.blocked_id=a))
$$;
create function hb_play.goal(monday date) returns integer language sql immutable set search_path='' as $$
  select 3+mod((monday-date '2020-01-06')/7,2)
$$;

-- Freeze the ready roster at the actual start. Only those still ready at finish qualify.
create function hb_play.on_round() returns trigger language plpgsql security definer set search_path='' as $$
declare
  d date := (new.ended_at at time zone 'Europe/Paris')::date;
  monday date := date_trunc('week',d::timestamp)::date;
  party uuid[]; u uuid; n integer; days integer; today integer; reward integer;
begin
  if auth.uid() is null or not hb_play.eligible(auth.uid()) then return new; end if;
  if old.status='ready_check' and new.status='in_game' then
    insert into hb_play.starters(session_id,player)
      select new.id,m.user_id from public.squad_game_session_members m
      join public.squad_members sm on sm.squad_id=new.squad_id and sm.user_id=m.user_id
      where m.session_id=new.id and m.squad_id=new.squad_id and m.readiness='ready'
        and hb_play.eligible(m.user_id) on conflict do nothing;
    update hb_play.live set solo_since=null where player in
      (select player from hb_play.starters where session_id=new.id);
    return new;
  end if;
  if old.status='in_game' and new.status='finished' and new.ended_at-new.started_at
      between interval '10 minutes' and interval '12 hours' then
    select array_agg(m.user_id order by m.user_id) into party
      from hb_play.starters a
      join public.squad_game_session_members m on m.session_id=a.session_id and m.user_id=a.player
      join public.squad_members sm on sm.squad_id=new.squad_id and sm.user_id=m.user_id
      where a.session_id=new.id and m.squad_id=new.squad_id and m.readiness='ready' and hb_play.eligible(m.user_id);
    if cardinality(party)>=2 then
      foreach u in array party loop
        perform pg_advisory_xact_lock(hashtextextended('hb-round-'||u::text,0));
        if exists(select from hb_play.rounds r where r.player=u and r.ended>new.started_at) then continue; end if;
        select count(*),count(distinct r.day),count(*) filter(where r.day=d) into n,days,today
          from hb_play.rounds r where r.player=u and r.day between monday and d and r.xp>0;
        reward:=0;
        if today<3 then
          reward:=50 + case when n=0 then 25 else 0 end
                     + case when n+1=hb_play.goal(monday) then 75 else 0 end
                     + case when days=1 and today=0 then 50 else 0 end;
        end if;
        insert into hb_play.rounds values(u,new.id,new.ended_at,d,reward) on conflict do nothing;
      end loop;
    end if;
  end if;
  if new.status in ('finished','cancelled') then delete from hb_play.starters where session_id=new.id; end if;
  return new;
end $$;

create trigger hb_finished_round after update of status on public.squad_game_sessions
  for each row when (old.status is distinct from new.status) execute function hb_play.on_round();

create function hb_play.score(u uuid) returns bigint language sql stable set search_path='' as $$
  select coalesce((select sum(xp) from hb_play.rounds where player=u),0)
       + 10*(select count(*) from hb_play.solo where player=u)
$$;

create function hb_play.journey() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  d date:=(now() at time zone 'Europe/Paris')::date;
  monday date:=date_trunc('week',d::timestamp)::date;
begin
  if not hb_play.eligible(me) then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'xp', hb_play.score(me),
    'reset', (monday+7)::timestamp at time zone 'Europe/Paris',
    'target',hb_play.goal(monday),
    'solo',exists(select from hb_play.solo where player=me and day=d),
    'week',(select count(*) from hb_play.rounds where player=me and day>=monday and xp>0),
    'today',(select count(*) from hb_play.rounds where player=me and day=d and xp>0),
    'days',(select count(distinct day) from hb_play.rounds where player=me and day>=monday and xp>0),
    'praise',(select jsonb_build_object('team',count(*) filter(where kind='team'),
        'kind',count(*) filter(where kind='kind'),'comms',count(*) filter(where kind='comms'))
        from hb_play.praise where recipient=me),
    'mates',coalesce((select jsonb_agg(x order by x.ended desc) from (
        select distinct on (b.player) b.player,b.session_id,b.ended,coalesce(p.display_name,p.username,'Joueur') as name
        from hb_play.rounds a join hb_play.rounds b on b.session_id=a.session_id
        join public.profiles p on p.id=b.player
        where a.player=me and a.ended>now()-interval '7 days' and hb_play.visible(me,b.player)
          and not exists (select from hb_play.praise c where c.sender=me and c.recipient=b.player and c.sent>now()-interval '7 days')
        order by b.player,b.ended desc
    ) x),'[]'::jsonb),
    'recent',coalesce((select jsonb_agg(row_to_json(x) order by ended desc) from (
      select r.ended,r.xp,g.name from hb_play.rounds r
        left join public.squad_game_sessions s on s.id=r.session_id left join public.games g on g.id=s.game_id
        where r.player=me order by r.ended desc limit 4
    ) x),'[]'::jsonb)
  );
end $$;

create function hb_play.cheer(mate uuid, round_id uuid, category text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if not hb_play.eligible(me) or mate is null or not hb_play.visible(me,mate) or category is null
     or category not in ('team','kind','comms') then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hb-cheer-'||me::text||mate::text,0));
  if not exists(select from hb_play.rounds a join hb_play.rounds b on b.session_id=a.session_id
      where a.player=me and b.player=mate and a.session_id=round_id and a.ended>now()-interval '7 days')
    or exists(select from hb_play.praise where sender=me and recipient=mate and sent>now()-interval '7 days')
    then raise exception 'invalid_round'; end if;
  insert into hb_play.praise(sender,recipient,session_id,kind) values(me,mate,round_id,category);
end $$;

-- Touch every ~30 s. No duration, points or player identity are accepted from the client.
create function hb_play.heartbeat(owner_id uuid, run_id uuid, shared_game bigint, bonus boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  d date:=(now() at time zone 'Europe/Paris')::date;
  prior hb_play.live;
  continuous boolean;
  can_solo boolean;
  awarded boolean:=false;
  started timestamptz;
begin
  if me is null or me is distinct from owner_id or run_id is null then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hb-live-'||me::text,0));
  if (shared_game is null and not coalesce(bonus,false)) or not hb_play.eligible(me) then
    delete from hb_play.live where player=me and token=run_id;
    return jsonb_build_object('shared',false,'awarded',false);
  end if;
  if shared_game is not null and (not exists(select from public.games where id=shared_game and is_active)
      or not exists(select from public.user_presence where user_id=me and status in ('online','away','dnd')
                     and last_seen_at>now()-interval '90 seconds')
      or exists(select from public.profile_privacy_settings where user_id=me and not show_games)) then
    shared_game:=null;
  end if;
  select * into prior from hb_play.live where player=me;
  continuous:=prior.token=run_id and prior.beat>now()-interval '90 seconds';
  can_solo:=coalesce(bonus,false)
    and not exists(select from hb_play.starters where player=me)
    and not exists(select from hb_play.solo where player=me and day=d);
  if can_solo then
    started:=case when continuous then coalesce(prior.solo_since,now()) else now() end;
    started:=greatest(started,d::timestamp at time zone 'Europe/Paris');
    if started<=now()-interval '10 minutes' then
      insert into hb_play.solo values(me,d) on conflict do nothing;
      awarded:=found;
      started:=null;
    end if;
  end if;
  if shared_game is null and started is null then
    delete from hb_play.live where player=me and token=run_id;
  else
    insert into hb_play.live values(me,run_id,shared_game,
      case when shared_game is null then null
           when continuous and prior.game=shared_game then prior.shared_since else now() end,started,now())
    on conflict(player) do update set token=excluded.token,game=excluded.game,shared_since=excluded.shared_since,
      solo_since=excluded.solo_since,beat=excluded.beat;
  end if;
  return jsonb_build_object('shared',shared_game is not null,'awarded',awarded,
    'seconds',case when started is not null then floor(extract(epoch from now()-started)) end);
end $$;

create function hb_play.peers(ids uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if not hb_play.eligible(me) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'player',f.id,'level',1+hb_play.score(f.id)/250,
    'praise',(select count(*) from hb_play.praise where recipient=f.id),
    'game',g.name,'seconds',case when g.id is not null then floor(extract(epoch from now()-l.shared_since)) end,
    'ttl',case when g.id is not null then greatest(0,floor(extract(epoch from least(l.beat,p.last_seen_at)+interval '90 seconds'-now()))) end
  )) from (
    select distinct x as id from unnest(ids[1:100]) x
    where hb_play.visible(me,x) and exists(select from public.friendships r where r.status='accepted'
        and least(r.requester_id,r.addressee_id)=least(me,x) and greatest(r.requester_id,r.addressee_id)=greatest(me,x))
  ) f left join public.user_presence p on p.user_id=f.id
  left join hb_play.live l on l.player=f.id and p.status in ('online','away','dnd')
     and p.last_seen_at>now()-interval '90 seconds' and l.beat>now()-interval '90 seconds'
     and not exists(select from public.profile_privacy_settings where user_id=f.id and not show_games)
  left join public.games g on g.id=l.game and g.is_active),'[]'::jsonb);
end $$;

-- Even if the client crashes, game names stop being visible after 90 seconds.
-- Remove expired rows independently of client traffic. No game history.
do $cleanup$
begin
  if exists(select from pg_extension where extname='pg_cron') then
    perform cron.schedule('hb-play-expire-v33','*/5 * * * *',
      $job$delete from hb_play.live where beat < now() - interval '90 seconds'$job$);
  end if;
end $cleanup$;

-- Only the four checked entry points are reachable. No direct table access.
revoke all on all functions in schema hb_play from public,anon,authenticated;
grant usage on schema hb_play to authenticated;
grant execute on function hb_play.journey(),hb_play.cheer(uuid,uuid,text),
  hb_play.heartbeat(uuid,uuid,bigint,boolean),hb_play.peers(uuid[]) to authenticated;

create function public.hb_journey_v33() returns jsonb language sql stable security invoker
  set search_path='' as $$ select hb_play.journey() $$;
create function public.hb_cheer_v33(mate uuid, round_id uuid, category text) returns void language sql security invoker
  set search_path='' as $$ select hb_play.cheer(mate,round_id,category) $$;
create function public.hb_activity_v33(owner_id uuid, run_id uuid, shared_game bigint, bonus boolean) returns jsonb language sql security invoker
  set search_path='' as $$ select hb_play.heartbeat(owner_id,run_id,shared_game,bonus) $$;
create function public.hb_peers_v33(ids uuid[]) returns jsonb language sql stable security invoker
  set search_path='' as $$ select hb_play.peers(ids) $$;
revoke all on function public.hb_journey_v33(),public.hb_cheer_v33(uuid,uuid,text),
  public.hb_activity_v33(uuid,uuid,bigint,boolean),public.hb_peers_v33(uuid[]) from public,anon,authenticated;
grant execute on function public.hb_journey_v33(),public.hb_cheer_v33(uuid,uuid,text),
  public.hb_activity_v33(uuid,uuid,bigint,boolean),public.hb_peers_v33(uuid[]) to authenticated;
