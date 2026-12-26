-- Nuit polaire. Installation is preview-only. A later operator action must explicitly
-- set opens_at. No API is exposed for opening or extending the season.
create table hb_play.season_one (
  singleton boolean primary key default true check(singleton),
  opens_at timestamptz
);
insert into hb_play.season_one default values;
create table hb_play.s1_days (
  player uuid references auth.users(id) on delete cascade,
  day date not null,
  games smallint not null default 0 check(games between 0 and 3),
  thanked boolean not null default false,
  points int generated always as (
    (case when games>=1 then 40 else 0 end) +
    (case when games>=2 then 30 else 0 end) +
    (case when games>=3 or (games>=1 and thanked) then 30 else 0 end)
  ) stored,
  primary key(player,day)
);
create table hb_play.s1_listed (
  player uuid primary key references auth.users(id) on delete cascade
);
alter table hb_play.season_one enable row level security;
alter table hb_play.s1_days enable row level security;
alter table hb_play.s1_listed enable row level security;
revoke all on hb_play.season_one,hb_play.s1_days,hb_play.s1_listed from public,anon,authenticated;

insert into public.profile_cosmetics(slug,name,cosmetic_type,rarity,unlock_method,unlock_label,price_eur_cents,style,is_active) values
 ('hb_s1_arc','Arc boréal','frame','rare','granted','Saison 1 · 100 points',null,
  '{"class":"polar-arc","accent":"#5ef4da","gradient":"linear-gradient(115deg,#161236,#7483ff,#79f7e1)"}',true),
 ('hb_s1_fjord','Fjord de minuit','banner','epic','granted','Saison 1 · 400 points',null,
  '{"class":"polar-fjord","gradient":"linear-gradient(115deg,#14132e,#24457a,#5cddc6)"}',true),
 ('hb_s1_crown','Couronne astrale','frame','legendary','granted','Saison 1 · 900 points',null,
  '{"class":"polar-crown","accent":"#ffe6a9","gradient":"linear-gradient(110deg,#403758,#69f7ea,#ffdc88)"}',true),
 ('hb_s1_wolf','Loup céleste','banner','legendary','granted','Saison 1 · 1 500 points',null,
  '{"class":"polar-wolf","gradient":"linear-gradient(110deg,#140f26,#644184,#8fd4da)"}',true);

-- Only immutable awards in the existing game pipeline count. A single upsert
-- serializes concurrent completions. No desktop clock, client score or claimed ID.
create function hb_play.s1_earn() returns trigger language plpgsql security definer set search_path='' as $$
declare
  opening timestamptz; closing timestamptz; at_time timestamptz; u uuid;
  local_day date; total integer; is_cheer boolean:=tg_table_name='praise';
begin
  select opens_at into opening from hb_play.season_one where singleton;
  closing:=opening+interval '1440 hours';
  if opening is null or now()<opening or now()>=closing or auth.uid() is null then return new; end if;
  if is_cheer then
    u:=new.sender;
    at_time:=new.sent;
    if u<>auth.uid() then return new; end if;
  else
    u:=new.player;
    at_time:=new.ended;
  end if;
  if at_time<opening or at_time>=closing or not hb_play.eligible(u) then return new; end if;
  local_day:=(at_time at time zone 'Europe/Paris')::date;
  if is_cheer and not exists(
    select 1 from hb_play.rounds r where r.player=u and r.session_id=new.session_id
      and r.ended>=opening and r.ended<=at_time and r.day=local_day
  ) then return new; end if;
  insert into hb_play.s1_days as d(player,day,games,thanked)
    values(u,local_day,case when is_cheer then 0 else 1 end,is_cheer)
    on conflict(player,day) do update set games=least(3,d.games+excluded.games),thanked=d.thanked or excluded.thanked
    where d.points<100;
  if not found then return new; end if;
  select sum(points) into total from hb_play.s1_days where player=u;
  insert into public.user_cosmetics(user_id,cosmetic_id,source)
    select u,c.id,'granted' from (values ('hb_s1_arc',100),('hb_s1_fjord',400),('hb_s1_crown',900),('hb_s1_wolf',1500))
      as prize(slug,threshold) join public.profile_cosmetics c on c.slug=prize.slug
    where c.is_active and total>=prize.threshold on conflict(user_id,cosmetic_id) do nothing;
  return new;
end $$;
create trigger s1_finished after insert on hb_play.rounds for each row execute function hb_play.s1_earn();
create trigger s1_thanked after insert on hb_play.praise for each row execute function hb_play.s1_earn();

create function hb_play.s1_visibility(listed boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if me is null or listed is null then raise exception 'not_allowed'; end if;
  if listed then
    if not hb_play.eligible(me) or not exists(select from hb_play.season_one
      where opens_at<=now() and now()<opens_at+interval '1440 hours') then raise exception 'season_closed'; end if;
    insert into hb_play.s1_listed values(me) on conflict do nothing;
  else
    delete from hb_play.s1_listed where player=me;
  end if;
  return listed;
end $$;

create function hb_play.s1_read(audience text,period text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  me uuid:=auth.uid(); opening timestamptz; closing timestamptz; phase text; d date; since_day date;
  board jsonb:='[]'; position bigint; mine int:=0; today hb_play.s1_days%rowtype; my_squad uuid;
begin
  if not hb_play.eligible(me) then raise exception 'not_allowed'; end if;
  if audience is null or audience not in ('all','friends','squad') or period is null or period not in ('season','week','month')
    then raise exception 'invalid_filter'; end if;
  select opens_at into opening from hb_play.season_one where singleton;
  closing:=opening+interval '1440 hours';
  if opening is null or now()<opening then return jsonb_build_object('phase','preview'); end if;
  phase:=case when now()<closing then 'live' else 'ended' end;
  d:=(least(now(),closing-interval '1 microsecond') at time zone 'Europe/Paris')::date;
  since_day:=case period when 'week' then date_trunc('week',d::timestamp)::date
    when 'month' then date_trunc('month',d::timestamp)::date else (opening at time zone 'Europe/Paris')::date end;
  select * into today from hb_play.s1_days where player=me and day=d;
  select coalesce(sum(points),0) into mine from hb_play.s1_days where player=me;
  if audience='squad' then
    select s.id into my_squad from public.squads s join public.squad_members m on m.squad_id=s.id
      where m.user_id=me and s.status='temporary' order by s.created_at desc limit 1;
  end if;
  with participants as (
    select v.player from hb_play.s1_listed v
    where (v.player=me or hb_play.visible(me,v.player))
      and (audience='all' or (audience='friends' and (v.player=me or exists(
        select from public.friendships f where f.status='accepted' and
          ((f.requester_id=me and f.addressee_id=v.player) or (f.addressee_id=me and f.requester_id=v.player)))))
        or (audience='squad' and exists(
          select from public.squad_members m where m.squad_id=my_squad and m.user_id=v.player)))
  ), totals as (
    select v.player,sum(s.points) as points from participants v join hb_play.s1_days s on s.player=v.player
      where s.day between since_day and d group by v.player having sum(s.points)>0
  ), ordered as (
    select t.player,t.points,rank() over(order by t.points desc) as place,
      coalesce(nullif(p.username,''),nullif(p.display_name,''),'Joueur') as name
      from totals t join public.profiles p on p.id=t.player
  ), short_list as (
    select * from ordered order by place,player limit 50
  )
  select coalesce((select jsonb_agg(jsonb_build_object('name',name,'points',points,'place',place,'self',player=me) order by place,player)
       from short_list),'[]'::jsonb),(select place from ordered where player=me)
    into board,position;
  return jsonb_build_object('phase',phase,'end',closing,'refresh',least(closing,(d+1)::timestamp at time zone 'Europe/Paris'),
    'points',mine,'games',coalesce(today.games,0),'thanks',coalesce(today.thanked,false),'today',coalesce(today.points,0),
    'listed',exists(select from hb_play.s1_listed where player=me),'position',position,'rows',board);
end $$;

revoke all on function hb_play.s1_earn(),hb_play.s1_visibility(boolean),hb_play.s1_read(text,text) from public,anon,authenticated;
grant execute on function hb_play.s1_visibility(boolean),hb_play.s1_read(text,text) to authenticated;
create function public.hb_season_v36(audience text,period text) returns jsonb language sql stable security invoker
  set search_path='' as $$select hb_play.s1_read(audience,period)$$;
create function public.hb_season_visibility_v36(listed boolean) returns boolean language sql security invoker
  set search_path='' as $$select hb_play.s1_visibility(listed)$$;
revoke all on function public.hb_season_v36(text,text),public.hb_season_visibility_v36(boolean) from public,anon,authenticated;
grant execute on function public.hb_season_v36(text,text),public.hb_season_visibility_v36(boolean) to authenticated;
