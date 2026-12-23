-- Test inventory only. Replace the digest placeholder during provisioning.
create schema if not exists hb_shop_test;
revoke all on schema hb_shop_test from public, anon, authenticated;
create table if not exists hb_shop_test.players(
 uid uuid primary key references auth.users(id) on delete cascade,
 rev integer not null check (rev>0), ledger jsonb not null
);
create table if not exists hb_shop_test.events(
 id text primary key, doc jsonb not null, received_at timestamptz not null default now()
);
create index if not exists hb_shop_ref on hb_shop_test.events ((doc->>'ref'));
create index if not exists hb_shop_sub on hb_shop_test.events ((doc->>'sub'));
create index if not exists hb_shop_pi on hb_shop_test.events ((doc->>'pi'));
create index if not exists hb_shop_bill on hb_shop_test.events ((doc->>'bill'));
alter table hb_shop_test.players enable row level security;
alter table hb_shop_test.events enable row level security;
revoke all on all tables in schema hb_shop_test from public,anon,authenticated;

-- Only the Next.js server has this independent, sandbox-scoped credential.
-- No service_role key and no access to the profile or production inventory.
create or replace function public.hb_shop_test_v27(cmd text,player uuid,revision integer,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 hdr text := current_setting('request.headers',true)::jsonb->>'x-hb-store';
 doc jsonb;
 ver integer;
 signals jsonb;
begin
 if hdr is null or length(hdr)<>96 or encode(sha256(convert_to(hdr,'UTF8')),'hex') is distinct from '__TOKEN_DIGEST__'
 then raise insufficient_privilege using message='Unauthorized'; end if;
 if cmd='ready' then return 'true'::jsonb; end if;
 if cmd='signal' and payload->>'id' like 'evt_%' and length(payload::text)<4096 then
   insert into hb_shop_test.events(id,doc) values(payload->>'id',payload) on conflict(id) do nothing;
   return 'true'::jsonb;
 end if;
 if player is null then raise invalid_parameter_value; end if;
 if cmd='save' then
   if revision=0 then
    insert into hb_shop_test.players(uid,rev,ledger) values(player,1,payload) on conflict(uid) do nothing;
   else
    update hb_shop_test.players set rev=rev+1,ledger=payload where uid=player and rev=revision;
   end if;
   return to_jsonb(found);
 end if;
 if cmd<>'load' then raise invalid_parameter_value; end if;
 select p.rev,p.ledger into ver,doc from hb_shop_test.players p where p.uid=player;
 if doc is null then return jsonb_build_object('rev',0,'facts','[]'::jsonb); end if;
 -- Lookup is independent of arrival order. Only sanitized signed events are stored.
 with orders as (select value->>'id' as ref from jsonb_array_elements(doc->'orders')),
 sessions as (select e.doc as d from hb_shop_test.events e join orders o on e.doc->>'ref'=o.ref where e.doc->>'kind'='checkout'),
 recurring as (select distinct e.doc as d from hb_shop_test.events e join sessions s on e.doc->>'sub'=s.d->>'sub' where e.doc->>'kind' in ('sub','bill')),
 payments as (select distinct e.doc as d from hb_shop_test.events e join recurring b on e.doc->>'bill'=b.d->>'bill' where e.doc->>'kind'='payment'),
 related as (select * from sessions union select * from recurring union select * from payments),
 all_signals as (select * from related union select e.doc from hb_shop_test.events e join related r on e.doc->>'pi'=r.d->>'pi' where e.doc->>'kind'='reverse')
 select coalesce(jsonb_agg(a.d order by (a.d->>'at')::bigint,a.d->>'id'),'[]'::jsonb) into signals from all_signals a;
 return jsonb_build_object('rev',ver,'ledger',doc,'facts',signals);
end;
$fn$;
revoke all on function public.hb_shop_test_v27(text,uuid,integer,jsonb) from public,authenticated,anon;
grant execute on function public.hb_shop_test_v27(text,uuid,integer,jsonb) to anon;
notify pgrst,'reload schema';
