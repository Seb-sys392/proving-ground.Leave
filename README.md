# Proving Ground

Drive, race and learn vehicle engineering on real physics, in the browser.

- **Drive** – open world: circuit with raised corner kerbs, gravel stage, skid pad, desert whoops, jumps and rocks. Porsche 911 GT3, Holden VY Berlina wagon, Trophy Truck.
- **Race** – time trials with lap timing, splits, track limits, personal-best ghosts and a leaderboard; live multiplayer rooms over Supabase Realtime.
- **Learn** – four modules (engines, suspension and dampers, tyres and vehicle dynamics, engineering maths) with interactive widgets, the live engine models and quizzes. Progress is saved per account.
- **Suspension lab** – 25 vehicles on a test rig: linkage kinematics, bypass shocks with check valves, valve-click and engine sound.
- **Engine lab** – the single-zone combustion lab (served as its own page for now).

Stack: Next.js 15 (App Router, JavaScript), React 19, three.js 0.160, Motion (`motion/react`), Supabase (auth, Postgres with row-level security, Realtime).

## How the simulation is packaged

All physics, models and sound live in `tools/src` as plain JavaScript (the same files as the original single-page sims).
`python3 tools/gen-core.py` bundles them into **`lib/sim/core.js`**, an ES module that exports `buildSimCore(THREE)`.
The page controllers (`world.js`, `lab.js`) become `startWorld(opts, hooks)` and `startLab()`; React components
(`components/SimHost.js`, `World.js`, `Lab.js`) render the markup, start a controller on mount and stop it on unmount.
Edit files in `tools/src`, then run the generator. Do not edit `lib/sim/core.js` by hand.

`startWorld` options: `mode` (`free` | `trial` | `race`), `car`, `grid`, `laps`.
Hooks: `onTick(lapInfo)`, `onLap(lap)`, `onFinish(result)`, `onSpawn`, `onBegin`, `onSettings`.
The returned API adds remote and ghost cars (`addOther`, `pushState`, `removeOther`), `snapshot()`, `freeze()`, `release()`, `respawn(slot)`, `setCar(key)`.

## Multiplayer model

Each browser runs its own car. It broadcasts a compact state about 15 times a second on the channel `room:CODE`.
Other drivers are drawn 120 ms behind their newest state, interpolated (position, quaternion, steering, wheel travel).
Presence keeps the roster. The host broadcasts `start` with a random grid; every client counts down 5 s and releases its car.
Results go to `race_results`. There is no authoritative server, so this is a friendly-racing model, not anti-cheat.

## Set-up

1. Create a Supabase project. Run `supabase/migrations/0001_init.sql` (SQL editor, or the Supabase MCP `apply_migration`).
2. In Supabase → Authentication → URL configuration, add your site URL and `https://YOUR-SITE/auth/callback` to the redirect list.
3. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. `npm install` then `npm run dev`.

## Live site

https://proving-ground-eight-wheat.vercel.app — every push to `main` deploys automatically.

## Deploy on Vercel

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project → Import** the repository (framework: Next.js, no other settings).
3. Add the two `NEXT_PUBLIC_SUPABASE_*` variables in Project → Settings → Environment Variables, then redeploy.
Every push to `main` then deploys by itself.

Without Supabase variables the site still runs: driving, labs and lessons work; accounts, saving and online racing are switched off.

## Data model (all tables use row-level security)

| table | contents | access |
|---|---|---|
| profiles | driver name | read: everyone · write: owner |
| laps | car, time, splits, valid | read: everyone (leaderboard) · write: owner |
| ghosts | replay samples of personal-best laps | read: everyone · write: owner |
| rooms | race room code, host, laps, status | read: signed-in · write: host |
| race_results | position, total, best lap | read: signed-in · write: owner |
| lesson_progress, quiz_attempts | learning progress | owner only |

`leaderboard` is a view: best valid lap per driver and car.
