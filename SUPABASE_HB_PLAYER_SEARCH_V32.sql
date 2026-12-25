-- Companion 1.0.34. Read-only search for authenticated players.
begin;
create schema if not exists hushback_search;
revoke all on schema hushback_search from public, anon, authenticated;
grant usage on schema hushback_search to authenticated;

-- Reverse blocks are deliberately invisible to the caller. Check both directions
-- here without giving clients access to another player's block list.
create or replace function hushback_search.lookup(p_query text, p_friends_only boolean)
returns table (id uuid, username text, display_name text, avatar_url text, is_friend boolean)
language sql stable security definer set search_path = '' as $$
  with input as (
    select (select auth.uid()) as viewer, lower(btrim(p_query)) as term
    where p_query is not null and char_length(p_query) <= 64
  ), contacts as (
    select f.addressee_id as person from public.friendships f, input i
    where f.requester_id=i.viewer and f.status='accepted'
    union
    select f.requester_id from public.friendships f, input i
    where f.addressee_id=i.viewer and f.status='accepted'
  )
  select p.id, p.username::text, p.display_name::text, p.avatar_url::text, c.person is not null
  from hushback_account.profiles p cross join input i
  left join contacts c on c.person=p.id
  where i.viewer is not null and p.id<>i.viewer and p.username is not null
    and (p_friends_only is false or c.person is not null)
    and ((p_friends_only is true and i.term='')
      or (char_length(i.term) between 3 and 64 and strpos(lower(p.username),i.term)>0))
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id=i.viewer and b.blocked_id=p.id)
         or (b.blocker_id=p.id and b.blocked_id=i.viewer)
    )
  order by (lower(p.username)=i.term) desc, starts_with(lower(p.username),i.term) desc,
           (c.person is not null) desc, lower(p.username), p.id
  limit case when p_friends_only then 100 else 12 end
$$;
revoke all on function hushback_search.lookup(text,boolean) from public, anon, authenticated;
grant execute on function hushback_search.lookup(text,boolean) to authenticated;

create or replace function public.hb_search_players_v32(p_query text, p_friends_only boolean default false)
returns table (id uuid, username text, display_name text, avatar_url text, is_friend boolean)
language sql stable security invoker set search_path = '' as $$
  select * from hushback_search.lookup(p_query,p_friends_only)
$$;
revoke all on function public.hb_search_players_v32(text,boolean) from public, anon, authenticated;
grant execute on function public.hb_search_players_v32(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
