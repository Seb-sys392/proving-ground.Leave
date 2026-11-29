-- Challenge results (quarter mile, jumps, wheelies, landings, climbs). Higher or lower is better depending on the challenge.
create table if not exists public.challenge_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge text not null check (challenge in ('drag400','jump','wheelie','bikevmax','landspit','land737','climb22','mach2')),
  score double precision not null check (score >= 0 and score < 1e7),
  detail text check (length(detail) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists challenge_scores_idx on public.challenge_scores (challenge, score);
create index if not exists challenge_scores_user on public.challenge_scores (user_id);
alter table public.challenge_scores enable row level security;
create policy "challenge scores readable" on public.challenge_scores for select using (true);
create policy "own challenge scores insert" on public.challenge_scores for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own challenge scores delete" on public.challenge_scores for delete to authenticated using ((select auth.uid()) = user_id);
grant select on public.challenge_scores to anon;
grant select, insert, delete on public.challenge_scores to authenticated;

-- best result per driver per challenge (direction depends on the challenge)
create or replace view public.challenge_board with (security_invoker = on) as
select distinct on (s.challenge, s.user_id)
  s.challenge, s.user_id, s.score, s.detail, s.created_at, coalesce(p.display_name, p.username, 'driver') as driver
from public.challenge_scores s left join public.profiles p on p.id = s.user_id
order by s.challenge, s.user_id,
  case when s.challenge in ('drag400','climb22','mach2') then s.score else -s.score end asc;
grant select on public.challenge_board to anon, authenticated;
