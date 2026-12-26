-- A single server-side cutoff distinguishes existing accounts from new sign-ups.
-- No microphone activity, search terms or search results are stored.
create table hb_play.guide_launch (
  singleton boolean primary key default true check(singleton),
  starts_at timestamptz not null default now()
);
insert into hb_play.guide_launch default values;
create table hb_play.guide_progress (
  player uuid primary key references auth.users(id) on delete cascade,
  stage smallint not null default 0 check(stage between 0 and 4)
);
alter table hb_play.guide_launch enable row level security;
alter table hb_play.guide_progress enable row level security;
revoke all on hb_play.guide_launch,hb_play.guide_progress from public,anon,authenticated;

insert into public.profile_cosmetics
  (slug,name,cosmetic_type,rarity,unlock_method,unlock_label,price_eur_cents,style,is_active)
values ('hb_first_signal','Premier signal','banner','rare','granted','Guide de bienvenue',null,
  '{"class":"first-signal","gradient":"linear-gradient(120deg,#0e1328,#412164,#d36ee2)"}',true);

-- Exact snapshot for optimistic conflict checks with the existing profile editor.
create function hb_play.guide_games(player_id uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'game_id',g.game_id,'platform_id',g.platform_id,'is_primary',g.is_primary,
    'rank_text',g.rank_text,'role_text',g.role_text,'mode_text',g.mode_text,
    'mic_enabled',g.mic_enabled,'crossplay_enabled',g.crossplay_enabled
  ) order by g.is_primary desc,g.id),'[]'::jsonb)
  from public.user_games g where g.user_id=player_id
$$;
revoke all on function hb_play.guide_games(uuid) from public,anon,authenticated;

create function hb_play.guide_run(p_viewer uuid,p_action text,p_game bigint,p_platform bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  progress smallint;
  matches jsonb;
  crossplay boolean;
  prize uuid;
begin
  if me is distinct from p_viewer or not hb_play.eligible(me) then raise exception 'not_allowed'; end if;
  if p_action='check' then
    return jsonb_build_object('offer',exists(
      select from auth.users u cross join hb_play.guide_launch l
      where u.id=me and u.created_at>=l.starts_at
        and not exists(select from hb_play.guide_progress p where p.player=me)
    ));
  end if;
  if p_action='visit' then
    insert into hb_play.guide_progress(player) values(me) on conflict do nothing;
  end if;
  select stage into progress from hb_play.guide_progress where player=me for update;
  if not found then raise exception 'guide_missing'; end if;
  if p_action in ('visit','snapshot') then
    null;
  elsif p_action='start' then
    progress:=greatest(progress,1);
  elsif p_action='games' and progress>=1 then
    if not exists(select from public.user_games u join public.games g on g.id=u.game_id
       where u.user_id=me and u.platform_id is not null and g.is_active)
      then raise exception 'choose_game'; end if;
    progress:=greatest(progress,2);
  elsif p_action='audio' and progress>=2 then
    -- This marks leaving the optional audio screen, even without device access.
    progress:=greatest(progress,3);
  elsif p_action='search' and progress>=3 then
    select u.crossplay_enabled into crossplay
      from public.user_games u join public.games g on g.id=u.game_id
      where u.user_id=me and u.game_id=p_game and u.platform_id=p_platform and g.is_active;
    if not found then raise exception 'games_changed'; end if;
    -- The same profile visibility and cross-play filters as normal matchmaking.
    select coalesce(jsonb_agg(to_jsonb(candidate)),'[]'::jsonb) into matches from (
      select distinct on (m.user_id) m.user_id as id,
        coalesce(nullif(m.display_name,''),nullif(m.username,''),'Joueur') as name,
        m.platform_name as platform, m.mode_text as mode
      from public.find_mates_profiles(p_game,p_platform,coalesce(crossplay,false)) m
      where hb_play.visible(me,m.user_id)
      order by m.user_id,(m.platform_id=p_platform) desc,m.is_primary desc
      limit 6
    ) candidate;
    -- The search and permanent grant are atomic. Zero results still completes the guide.
    select id into prize from public.profile_cosmetics where slug='hb_first_signal'
      and cosmetic_type='banner' and unlock_method='granted' and is_active;
    if prize is null then raise exception 'reward_unavailable'; end if;
    insert into public.user_cosmetics(user_id,cosmetic_id,source) values(me,prize,'granted')
      on conflict (user_id,cosmetic_id) do nothing;
    progress:=4;
  else
    raise exception 'invalid_guide_step';
  end if;
  update hb_play.guide_progress set stage=progress where player=me and stage<progress;
  return jsonb_build_object('stage',progress,'games',hb_play.guide_games(me),'matches',matches);
end $$;

create function public.hb_welcome_v38(p_viewer uuid,p_action text,p_games jsonb default null,
 p_previous jsonb default null,p_game bigint default null,p_platform bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if p_action='games' then
    -- Share the profile editor's per-user lock, and retain its RLS on writes.
    if auth.uid() is null or auth.uid() is distinct from p_viewer then raise exception 'not_allowed'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_viewer::text,22));
    if p_previous is distinct from (hb_play.guide_run(p_viewer,'snapshot',null,null)->'games')
      then raise exception 'games_changed'; end if;
    if jsonb_typeof(p_games) is distinct from 'array' or jsonb_array_length(p_games) not between 1 and 100
      then raise exception 'choose_game'; end if;
    if p_games is distinct from p_previous then
      perform public.save_my_games_v22(p_games);
    end if;
  end if;
  return hb_play.guide_run(p_viewer,p_action,p_game,p_platform);
end;
$$;
revoke all on function public.hb_welcome_v38(uuid,text,jsonb,jsonb,bigint,bigint),
  hb_play.guide_run(uuid,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.hb_welcome_v38(uuid,text,jsonb,jsonb,bigint,bigint),
  hb_play.guide_run(uuid,text,bigint,bigint) to authenticated;
