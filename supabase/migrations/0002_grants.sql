-- This project does not grant table access by default: give the API roles what the row-level policies expect.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.laps, public.ghosts, public.leaderboard to anon;
grant select on public.profiles, public.laps, public.ghosts, public.leaderboard, public.rooms, public.race_results to authenticated;
grant update on public.profiles to authenticated;
grant insert, delete on public.laps, public.ghosts to authenticated;
grant insert, update, delete on public.rooms to authenticated;
grant insert, update on public.race_results to authenticated;
grant select, insert, update, delete on public.lesson_progress, public.quiz_attempts to authenticated;
grant usage on all sequences in schema public to authenticated;
