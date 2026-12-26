-- Private storage. The only public interface is the authenticated RPC set below.
create table hb_play.beta_ideas (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references auth.users(id) on delete cascade,
  topic text not null check (topic in ('Companion','Squads','Messages','Vocal','Profil','Autre')),
  title text not null check (char_length(title) between 5 and 90),
  detail text not null check (char_length(detail) between 15 and 1200),
  state text not null default 'pending' check (state in ('pending','open','planned','done','declined','withdrawn')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  version int not null default 1,
  reviewed_by uuid references auth.users(id) on delete set null,
  reason text check (char_length(reason)<=300)
);
create index beta_ideas_owner on hb_play.beta_ideas(author,created_at desc);
create index beta_ideas_status on hb_play.beta_ideas(state,created_at);
create index beta_ideas_reviewer on hb_play.beta_ideas(reviewed_by);
create table hb_play.beta_votes (
  idea uuid references hb_play.beta_ideas(id) on delete cascade,
  voter uuid references auth.users(id) on delete cascade,
  primary key(idea,voter)
);
create index beta_votes_voter on hb_play.beta_votes(voter);
alter table hb_play.beta_ideas enable row level security;
alter table hb_play.beta_votes enable row level security;
revoke all on hb_play.beta_ideas,hb_play.beta_votes from public,anon,authenticated;

create function hb_play.beta_submit(p_topic text,p_title text,p_detail text) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); new_id uuid;
begin
  if not hb_play.eligible(me) or exists (
    select 1 from public.moderation_sanctions where user_id=me and sanction_type='mute'
    and is_active and starts_at<=now() and (ends_at is null or ends_at>now()) and revoked_at is null
  ) then raise exception 'not_allowed'; end if;
  p_title:=btrim(regexp_replace(p_title,'[[:space:]]+',' ','g'));
  p_detail:=regexp_replace(p_detail,'^[[:space:]]+|[[:space:]]+$','','g');
  if p_title is null or p_detail is null or char_length(p_title) not between 5 and 90
      or char_length(p_detail) not between 15 and 1200 then raise exception 'invalid_text'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hb_beta:'||me::text,0));
  if exists(select from hb_play.beta_ideas where author=me and lower(title)=lower(p_title)
           and state in ('pending','open','planned')) then raise exception 'duplicate_idea'; end if;
  if (select count(*) from hb_play.beta_ideas where author=me and created_at>now()-interval '24 hours')>=3
    then raise exception 'idea_limit'; end if;
  insert into hb_play.beta_ideas(author,topic,title,detail)
    values(me,p_topic,p_title,p_detail) returning id into new_id;
  return new_id;
end $$;

create function hb_play.beta_list(p_scope text,p_filter text,p_search text,p_sort text,p_page int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); result jsonb;
begin
  if not hb_play.eligible(me) or p_scope is null or p_scope not in ('board','mine','staff')
     or (p_scope='staff' and public.is_admin_role() is not true) then raise exception 'not_allowed'; end if;
  if p_page is null or p_page not between 0 and 100000 then raise exception 'invalid_page'; end if;
  -- Author, voter and reviewer identifiers are never part of the response.
  with visible as (
    select i.*, (select count(*) from hb_play.beta_votes v where v.idea=i.id) as votes
    from hb_play.beta_ideas i where
      case p_scope
        when 'staff' then i.state<>'withdrawn'
        when 'mine' then i.author=me
        else i.state in ('open','planned','done') and (i.author=me or hb_play.visible(me,i.author))
      end
      and (p_filter='all' or i.state=p_filter)
      and (coalesce(p_search,'')='' or strpos(lower(i.title||' '||i.detail||' '||i.topic),lower(left(p_search,80)))>0)
  ), page as (
    select v.*, row_number() over(order by
      case when p_scope='staff' and p_filter='pending' then created_at end asc,
      case when p_sort='votes' then votes end desc,
      case when p_scope='board' then published_at else created_at end desc,id) as pos
    from visible v order by pos limit 12 offset p_page*12
  )
  select jsonb_build_object('total',(select count(*) from visible),'items',coalesce(jsonb_agg(
    jsonb_build_object('id',p.id,'title',p.title,'detail',p.detail,'topic',p.topic,
     'state',p.state,'version',p.version,'votes',p.votes,'mine',p.author=me,
     'date',case when p_scope='board' then published_at else created_at end,
     'voted',exists(select 1 from hb_play.beta_votes where idea=p.id and voter=me),
     'reason',case when p_scope<>'board' then p.reason end)
    order by p.pos),'[]'::jsonb)) into result from page p;
  return result;
end $$;

create function hb_play.beta_vote(p_id uuid,p_support boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_id uuid;
begin
  if not hb_play.eligible(me) or p_support is null then raise exception 'not_allowed'; end if;
  select author into owner_id from hb_play.beta_ideas where id=p_id and state='open' for update;
  if not found or not hb_play.visible(me,owner_id) then raise exception 'unavailable'; end if;
  if p_support then
    insert into hb_play.beta_votes(idea,voter) values(p_id,me) on conflict do nothing;
  else
    delete from hb_play.beta_votes where idea=p_id and voter=me;
  end if;
end $$;

create function hb_play.beta_decide(p_id uuid,p_version int,p_state text,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if not hb_play.eligible(me) then raise exception 'not_allowed'; end if;
  if p_state='withdrawn' then
    update hb_play.beta_ideas set state='withdrawn',version=version+1,reason=null
      where id=p_id and author=me and version=p_version and state in ('pending','open','planned');
  else
    if public.is_admin_role() is not true then raise exception 'not_allowed'; end if;
    if p_state='declined' and char_length(btrim(coalesce(p_reason,''))) not between 3 and 300
      then raise exception 'reason_required'; end if;
    update hb_play.beta_ideas set state=p_state, version=version+1, reviewed_by=me,
      published_at=case when p_state='declined' then null else coalesce(published_at,now()) end,
      reason=case when p_state='declined' then btrim(p_reason) end
    where id=p_id and version=p_version and state<>p_state and
      ((state in ('pending','declined') and p_state in ('open','declined'))
       or (state in ('open','planned','done') and p_state in ('open','planned','done','declined')));
  end if;
  if not found then raise exception 'report_changed'; end if;
end $$;

create function public.hb_beta_list_v37(p_scope text,p_filter text,p_search text,p_sort text,p_page int)
returns jsonb language sql stable security invoker set search_path='' as
$$ select hb_play.beta_list(p_scope,p_filter,p_search,p_sort,p_page) $$;
create function public.hb_beta_submit_v37(p_topic text,p_title text,p_detail text)
returns uuid language sql security invoker set search_path='' as
$$ select hb_play.beta_submit(p_topic,p_title,p_detail) $$;
create function public.hb_beta_vote_v37(p_id uuid,p_support boolean)
returns void language sql security invoker set search_path='' as
$$ select hb_play.beta_vote(p_id,p_support) $$;
create function public.hb_beta_decide_v37(p_id uuid,p_version int,p_state text,p_reason text)
returns void language sql security invoker set search_path='' as
$$ select hb_play.beta_decide(p_id,p_version,p_state,p_reason) $$;

revoke all on function hb_play.beta_list(text,text,text,text,int),hb_play.beta_submit(text,text,text),
  hb_play.beta_vote(uuid,boolean),hb_play.beta_decide(uuid,int,text,text),
  public.hb_beta_list_v37(text,text,text,text,int),public.hb_beta_submit_v37(text,text,text),
  public.hb_beta_vote_v37(uuid,boolean),public.hb_beta_decide_v37(uuid,int,text,text) from public,anon,authenticated;
grant execute on function hb_play.beta_list(text,text,text,text,int),hb_play.beta_submit(text,text,text),
  hb_play.beta_vote(uuid,boolean),hb_play.beta_decide(uuid,int,text,text),
  public.hb_beta_list_v37(text,text,text,text,int),public.hb_beta_submit_v37(text,text,text),
  public.hb_beta_vote_v37(uuid,boolean),public.hb_beta_decide_v37(uuid,int,text,text) to authenticated;
