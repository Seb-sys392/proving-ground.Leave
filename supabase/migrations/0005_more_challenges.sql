-- Three more challenges: gravel stage (car), enduro stage (bike), low-level gates (fighter). All three are timed, so lower is better.
alter table public.challenge_scores drop constraint if exists challenge_scores_challenge_check;
alter table public.challenge_scores add constraint challenge_scores_challenge_check
  check (challenge in ('drag400','jump','wheelie','bikevmax','landspit','land737','climb22','mach2','stagevy','enduro','gates'));

create or replace view public.challenge_board with (security_invoker = on) as
select distinct on (s.challenge, s.user_id)
  s.challenge, s.user_id, s.score, s.detail, s.created_at, coalesce(p.display_name, p.username, 'driver') as driver
from public.challenge_scores s left join public.profiles p on p.id = s.user_id
order by s.challenge, s.user_id,
  case when s.challenge in ('drag400','climb22','mach2','stagevy','enduro','gates') then s.score else -s.score end asc;
grant select on public.challenge_board to anon, authenticated;
