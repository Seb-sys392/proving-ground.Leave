-- Proving Ground: accounts, laps, ghosts, race rooms, learning progress.
-- Every table is owned per user (row-level security); leaderboards and room lists are readable by everyone signed in or not.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.laps (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null default 'circuit',
  car text not null check (car in ('gt3','vy','tt')),
  time_ms integer not null check (time_ms > 10000),
  splits_ms integer[] not null,
  valid boolean not null default true,
  mode text not null default 'trial' check (mode in ('trial','race')),
  created_at timestamptz not null default now()
);
create index if not exists laps_board on public.laps (track, car, time_ms) where valid;
create index if not exists laps_user on public.laps (user_id, created_at desc);

-- one replay per lap; only personal bests are kept by the client
create table if not exists public.ghosts (
  lap_id bigint primary key references public.laps(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  samples jsonb not null
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references auth.users(id) on delete cascade,
  track text not null default 'circuit',
  laps smallint not null default 3 check (laps between 1 and 20),
  status text not null default 'lobby' check (status in ('lobby','racing','finished')),
  created_at timestamptz not null default now()
);

create table if not exists public.race_results (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  car text not null,
  position smallint,
  total_ms integer not null,
  best_lap_ms integer,
  created_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null,
  lesson text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, module, lesson)
);

create table if not exists public.quiz_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null,
  score smallint not null,
  total smallint not null,
  answers jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- best valid lap per driver and car
create or replace view public.leaderboard with (security_invoker = on) as
select distinct on (l.track, l.car, l.user_id)
  l.track, l.car, l.user_id, l.id as lap_id, l.time_ms, l.splits_ms, l.created_at,
  coalesce(p.display_name, p.username, 'driver') as driver,
  exists (select 1 from public.ghosts g where g.lap_id = l.id) as has_ghost
from public.laps l left join public.profiles p on p.id = l.user_id
where l.valid
order by l.track, l.car, l.user_id, l.time_ms asc;

-- profile row for every new account; username from the sign-up form when given
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u text := nullif(regexp_replace(coalesce(new.raw_user_meta_data->>'username',''), '[^A-Za-z0-9_]', '', 'g'), '');
begin
  -- a name that is too short, too long or already taken is left empty, so sign-up never fails on it
  if u is not null and (length(u) not between 3 and 20 or exists (select 1 from public.profiles where lower(username) = lower(u))) then u := null; end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, u, coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.laps enable row level security;
alter table public.ghosts enable row level security;
alter table public.rooms enable row level security;
alter table public.race_results enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_attempts enable row level security;

-- profiles: public names, each person edits only their own
create policy "profiles readable" on public.profiles for select using (true);
create policy "own profile update" on public.profiles for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- laps and ghosts: public for leaderboards and ghost racing, written only by the owner
create policy "laps readable" on public.laps for select using (true);
create policy "own laps insert" on public.laps for insert with check ((select auth.uid()) = user_id);
create policy "own laps delete" on public.laps for delete using ((select auth.uid()) = user_id);
create policy "ghosts readable" on public.ghosts for select using (true);
create policy "own ghosts insert" on public.ghosts for insert with check ((select auth.uid()) = user_id and exists (select 1 from public.laps l where l.id = lap_id and l.user_id = (select auth.uid())));
create policy "own ghosts delete" on public.ghosts for delete using ((select auth.uid()) = user_id);

-- rooms: anyone signed in can see and join; only the host changes a room
create policy "rooms readable" on public.rooms for select to authenticated using (true);
create policy "host creates room" on public.rooms for insert to authenticated with check ((select auth.uid()) = host_id);
create policy "host updates room" on public.rooms for update to authenticated using ((select auth.uid()) = host_id);
create policy "host deletes room" on public.rooms for delete to authenticated using ((select auth.uid()) = host_id);

-- results: readable by everyone signed in, each driver posts their own
create policy "results readable" on public.race_results for select to authenticated using (true);
create policy "own result insert" on public.race_results for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own result update" on public.race_results for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- learning: private to each person
create policy "own progress" on public.lesson_progress for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own quiz attempts" on public.quiz_attempts for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
