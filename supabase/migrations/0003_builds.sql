-- Garage builds (custom cars) and laps set with them.
create table if not exists public.builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  data jsonb not null,
  public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists builds_user on public.builds (user_id, updated_at desc);
alter table public.builds enable row level security;
create policy "own or public builds readable" on public.builds for select using (public or (select auth.uid()) = user_id);
create policy "own builds insert" on public.builds for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own builds update" on public.builds for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own builds delete" on public.builds for delete to authenticated using ((select auth.uid()) = user_id);
grant select on public.builds to anon;
grant select, insert, update, delete on public.builds to authenticated;

alter table public.laps drop constraint if exists laps_car_check;
alter table public.laps add constraint laps_car_check check (car in ('gt3','vy','tt','custom'));
alter table public.laps add column if not exists build_id uuid references public.builds(id) on delete set null;
alter table public.laps add column if not exists build_name text;

drop view if exists public.leaderboard;
create view public.leaderboard with (security_invoker = on) as
select distinct on (l.track, l.car, l.user_id, coalesce(l.build_id::text,''))
  l.track, l.car, l.user_id, l.id as lap_id, l.time_ms, l.splits_ms, l.created_at,
  coalesce(p.display_name, p.username, 'driver') as driver,
  exists (select 1 from public.ghosts g where g.lap_id = l.id) as has_ghost,
  l.build_id, l.build_name
from public.laps l left join public.profiles p on p.id = l.user_id
where l.valid
order by l.track, l.car, l.user_id, coalesce(l.build_id::text,''), l.time_ms asc;
grant select on public.leaderboard to anon, authenticated;
