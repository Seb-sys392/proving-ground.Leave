-- Motocross jump challenge (distance, higher is better).
alter table public.challenge_scores drop constraint if exists challenge_scores_challenge_check;
alter table public.challenge_scores add constraint challenge_scores_challenge_check
  check (challenge in ('drag400','jump','bikejump','wheelie','bikevmax','landspit','land737','xwind','climb22','mach2','stagevy','enduro','gates'));
