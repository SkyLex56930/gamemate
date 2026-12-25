-- Companion 1.0.33. Only the two cropped WebPs are shared. They are never public
-- bucket objects, and are not part of get_my_squad_state (called for every chat change).
begin;
create table if not exists public.squad_appearance (
  squad_id uuid primary key references public.squads(id) on delete cascade,
  version uuid not null default gen_random_uuid(),
  accent text check (accent ~ '^#[a-fA-F0-9]{6}$'),
  preset text not null default 'squad' check (preset in ('squad','horizon','aurora','orbit')),
  shape text not null default 'shield' check (shape in ('shield','circle','square')),
  use_legacy boolean not null default true,
  logo text,
  banner text,
  constraint squad_logo_size check (logo is null or (
    octet_length(logo) between 48 and 85000 and
    logo ~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$' and
    substring(decode(substr(logo,24),'base64') from 9 for 7) = decode('57454250565038','hex')
  )),
  constraint squad_banner_size check (banner is null or (
    octet_length(banner) between 48 and 350000 and
    banner ~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$' and
    substring(decode(substr(banner,24),'base64') from 9 for 7) = decode('57454250565038','hex')
  ))
);

alter table public.squad_appearance enable row level security;
revoke all on public.squad_appearance from public, anon, authenticated;
grant select,insert on public.squad_appearance to authenticated;
grant update(version,accent,preset,shape,use_legacy,logo,banner) on public.squad_appearance to authenticated;

drop policy if exists squad_design_members on public.squad_appearance;
create policy squad_design_members on public.squad_appearance for select to authenticated
using (exists (
  select 1 from public.squad_members m join public.squads s on s.id=m.squad_id
  where m.squad_id=squad_appearance.squad_id and m.user_id=(select auth.uid())
    and s.status='temporary'
));

drop policy if exists squad_design_create on public.squad_appearance;
create policy squad_design_create on public.squad_appearance for insert to authenticated
with check (exists (
  select 1 from public.squads s where s.id=squad_appearance.squad_id
    and s.owner_id=(select auth.uid()) and s.status='temporary'
));

drop policy if exists squad_design_edit on public.squad_appearance;
create policy squad_design_edit on public.squad_appearance for update to authenticated
using (exists (
  select 1 from public.squads s where s.id=squad_appearance.squad_id
    and s.owner_id=(select auth.uid()) and s.status='temporary'
))
with check (exists (
  select 1 from public.squads s where s.id=squad_appearance.squad_id
    and s.owner_id=(select auth.uid()) and s.status='temporary'
));

do $$
begin
  if exists (select from pg_publication where pubname='supabase_realtime')
    and not exists (select from pg_publication_tables where pubname='supabase_realtime'
                    and schemaname='public' and tablename='squad_appearance') then
    alter publication supabase_realtime add table public.squad_appearance;
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
