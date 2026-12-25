# Proving Ground

Drive, ride, fly, race and learn engineering on real physics, in the browser.

- **Play** (`/play`) – one open world for every mode: a 2 km test area (circuit with raised kerbs, gravel stage, skid pad, desert whoops, jumps, rocks, airstrip) inside a 16 km world generated from a seed: cities, towns, villages, desert outposts, mountain hamlets, farms, factories, wind farms, radio masts, roads and an air force base. M shows the map, N makes a new world, O changes the time of day (midday to night, with street, runway and vehicle lights), H shows the controls.
  - **Drive** – Porsche 911 GT3, Holden VY Berlina wagon, Trophy Truck, plus garage builds. The frame is a soft body: it dents, buckles and stays bent in a crash; the wheels move with their mounts (a crushed nose pushes the front wheels back and splays them) and the car pulls (R repairs it).
  - **Ride** – six motorcycles on engine-lab engines; lean balance with a countersteering rider, friction-circle grip, wheelies and stoppies about the axles.
  - **Fly** – soft-body airframes that crumple where they hit; retractable gear (G) on every aircraft; Blender-modelled skins over the structure ("see-through" shows the frame); cockpits with live instruments — round gauges, a reflector sight, MFDs with a conformal HUD, airliner PFD/ND/EICAS and an FPV display for the RC jet (drag to look around); Spitfire, radial trainer, RC jet (JetCat P100), Starfighter (J79), Hornet (2 × F404) and Raptor (2 × F119) with fly-by-wire and thrust vectoring, and a twin-jet airliner. Jet engines run the engine lab's gas-turbine model; pilots grey out and can G-LOC; loud cockpit warnings.
- **Challenges** (`/challenges`) – quarter mile, desert jumps (truck and motocross), gravel stage, enduro stage, longest wheelie, runway top speed, Spitfire, airliner and crosswind landings, low-level gates, time to 10,000 m, Mach 2 dash; personal bests and an online board.
- **Garage** – rebuild an engine, write its fuel and ignition maps, set gearing and suspension, run it on the dyno, then drive it.
- **Race** – time trials with lap timing, splits, track limits, personal-best ghosts and a leaderboard; live multiplayer rooms over Supabase Realtime.
- **Learn** – six modules (engines, suspension and dampers, tyres and dynamics, structures, motorcycles, flight) with interactive widgets and quizzes. Progress is saved per account.
- **Suspension lab** and **Engine lab** – every linkage and bypass shock on a test rig; 31 piston, rotary and turbine engines.
- **Wind tunnel** (`/tunnel`) – a WebGPU lattice-Boltzmann solver (D3Q19, Smagorinsky LES, momentum-exchange forces) in `lib/cfd`. It voxelises the game's aircraft, cars and bikes or an uploaded OBJ / STL / glTF and reports Cd, Cl and Cm with OpenFOAM `forceCoeffs` conventions (and writes a `forceCoeffs.dat`).

Stack: Next.js 15 (App Router, JavaScript), React 19, three.js 0.160, Motion (`motion/react`), Supabase (auth, Postgres with row-level security, Realtime).

## How the simulation is packaged

All physics, models and sound live in `tools/src` as plain JavaScript (the same files as the original single-page sims).
`python3 tools/gen-core.py` bundles them into **`lib/sim/core.js`**, an ES module that exports `buildSimCore(THREE)`.
The page controllers (`world.js`, `lab.js`) become `startWorld(opts, hooks)` and `startLab()`; React components
(`components/SimHost.js`, `World.js`, `Lab.js`) render the markup, start a controller on mount and stop it on unmount.
Edit files in `tools/src`, then run the generator. Do not edit `lib/sim/core.js` by hand.

`startWorld` options: `mode` (`free` | `trial` | `race` | `challenge`), `kind` (`car` | `bike` | `plane`), `car`, `ride`, `challenge`, `grid`, `laps`.
The world seed is kept per browser in free play (`?seed=` picks one); every other mode uses seed 1.
Hooks: `onTick(lapInfo)`, `onLap(lap)`, `onFinish(result)`, `onChallenge(result)`, `onSpawn`, `onBegin`, `onSettings`.
The returned API adds remote and ghost cars (`addOther`, `pushState`, `removeOther`), `snapshot()`, `freeze()`, `release()`, `respawn(slot)`, `setCar(key)`.

### Reference models (measured, not copied)

`tools/car_skin.py` builds car skins by slicing reference models into sections and lofting our own shell through those
measurements (window, lamp and trim positions come from the nearest reference surface); `tools/air_profile.py` measures fuselage
profiles. No reference mesh is shipped. Thanks to the authors (Sketchfab):
- F-104 Starfighter by Mikhail_Zelenov, CC BY 4.0 — F-104 fuselage profile
- F/A-18E with AGM-84D Harpoon by Jeyhun1985, CC BY 4.0 — F/A-18 fuselage profile

The Porsche uses simplified reference parts: body panels, cabin, roll cage, lamps and wheels. Changes: scaled to the road car, recoloured,
badges and lettering removed, split into parts. The flat-six, gearbox, cooling, fuel, electrics, brakes and exhaust are original work.
The licence is **non-commercial, share-alike**: `public/models/cars/gt3.glb` is also CC BY-NC-SA 4.0. Remove or replace that file before any
commercial use of this app (paid access, adverts, sponsorship).

- [2023 Porsche 911 GT3 R Rennsport](https://sketchfab.com/ddiaz-design) by Ddiaz Design, CC BY-NC-SA 4.0

Build it with `python3 tools/vy/gt3.py <reference folder> public/models/cars/gt3.glb`.

The Trophy Truck uses simplified reference parts, as its CC BY 4.0 licence allows with credit: body, tube chassis, cockpit, suspension
arms and wheels. Changes: re-scaled, un-mirrored, recoloured, text and logos removed, split into parts. Its V8, dry sump, coolers,
fuel pumps, electrics, hoses and gearbox are original work. Build it with
`python3 tools/vy/truck.py <reference folder> public/models/cars/tt.glb`.
- [Trophy Truck](https://sketchfab.com/3d-models/trophy-truck-f7330976b5684a66b08bb1298b0b83b0) by DR1KING100K, CC BY 4.0

The Holden wagon also uses simplified reference panels, as its CC BY 4.0 licence allows with credit. Changes: simplified, re-scaled,
badges and plate text removed, off-road trim painted body colour, engine compartment opened. Its engine bay, driveline and
underbody are original work (`tools/vy/bay.py`).
- Holden Adventra LX6 (VZ, 2005) by [Nieve5677](https://sketchfab.com/iori308408), CC BY 4.0

Build it with `python3 tools/vy/build.py <reference folder> public/models/cars/vy.glb` (needs g++, numpy, scipy). Do not run
`car_skin.py` for `gt3`, `vy` or `tt`: it would write the old skins over these models.

### Vehicle systems (all three vehicles)

`tools/src/systems.js` simulates the engine bay part by part at 100 Hz: cooling, oil, air, fuel, ignition, electrics, ECU with OBD-II
codes, gearbox fluid, brakes and steering assist. `tools/src/detail3d.js` moves, bends, tears off and breaks the modelled parts with
the soft body, and `tools/src/sysui.js` draws the engine bay panel, camera, steam and fire. Damage comes from the deformed structure:
strain across a part, gaps that close, hoses that stretch. A healthy car drives exactly as its engine map says. Rates and limits are
engineering estimates, not manufacturer data. To add a car, give it an entry in `SYSDEF` (parts and constants) and `DETAILS`, and a GLB with matching part names.

`car_skin.py` and `tools/blender_carbody.py` made the earlier low-poly bodies. The game no longer uses them for these three vehicles.

`tools/aircraft_skin.py` runs the aircraft skin generator without Blender (same output as `tools/blender_aircraft.py`).

### 3D models made in Blender

`public/models/engines/*.glb` (closed engines) and `public/models/aircraft/*.glb` (aircraft skins) are generated, not drawn by hand.
`tools/blender_engines.py` builds the engines from the game's engine geometry. `tools/blender_aircraft.py` lofts each aircraft skin over
`tools/aircraft_geo.json`, the shape the game exports from its own airframe numbers (fuselage sections, wing stations, tail, fins).
Control surfaces are separate nodes (`ctl_ail_L/R`, `ctl_elev`, `ctl_rud_N`, `ctl_flap_L/R`) that the game hangs on its hinges; the
skin bends with the soft-body frame. In Blender: `exec(open('tools/blender_aircraft.py').read(), ns)`, then
`ns['build_all'](json.load(open('tools/aircraft_geo.json')), 'aircraft')`. Cockpits (instruments, HUD, FPV display) are drawn live in
`tools/src/cockpit.js`.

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
