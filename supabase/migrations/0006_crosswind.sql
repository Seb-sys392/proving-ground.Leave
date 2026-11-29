-- Crosswind landing challenge (scored in points, higher is better, so the board view needs no change).
alter table public.challenge_scores drop constraint if exists challenge_scores_challenge_check;
alter table public.challenge_scores add constraint challenge_scores_challenge_check
  check (challenge in ('drag400','jump','wheelie','bikevmax','landspit','land737','xwind','climb22','mach2','stagevy','enduro','gates'));
