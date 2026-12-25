# Proving Ground
Next.js 15, JavaScript, React 19, three.js 0.160, Supabase.

## Code
- Edit physics, models and sound in `tools/src`. Then run `npm run gen:core`.
- Never edit `lib/sim/core.js` by hand. It is generated.
- Do not run `car_skin.py` for `gt3`, `vy` or `tt`. It overwrites the new models.

## Checks
- Run `npm run build` once, after the last change. Do not repeat a check that passed unless the code changed.
- If you cannot see or hear a result, say so.

## Limits
- A push to `main` updates the live site. Ask me first.
- Do only the task. List other ideas at the end.
- Never commit keys. Keep the model credits. The app is non-commercial.
