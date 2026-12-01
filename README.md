# Gym Log

A free, private gym app that runs on iPhone and Android as an installable web app (PWA).

- **Today**: plans your session from your split, with target weights and reps
- **Logging**: weight, reps and how each exercise felt, plus a rest timer
- **Learning**: 👍 / 👎 / "never suggest" change what the planner picks; swap any exercise for one that trains the same muscle
- **Progression**: double progression. Hit the top of the rep range on every set and the weight goes up; fall short twice and it drops back
- **Progress**: strength charts (est. 1-rep max), weekly sets per muscle, workouts per week
- **Body**: body-weight log with a 7-entry average, and progress photos with side-by-side compare
- All data stays on the phone (IndexedDB). Back it up from Settings ⚙︎

## Install on your phone
Open the site, then:
- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ menu → *Install app* / *Add to Home screen*

## Develop
```
npm install
npm run dev        # http://localhost:5173 (also on your Wi-Fi IP for phone testing)
npm run build
```
- `src/lib/engine.ts`: planner and progression rules
- `src/lib/splits.ts`: training splits (edit to add your own)
- `src/data/slots.json`: which exercises can fill each slot
- `npm run check-data` rebuilds `src/data/exercises.json` from `scripts/source-exercises.json`

Pushing to `main` deploys to GitHub Pages automatically (`.github/workflows/deploy.yml`).

Exercise data: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain).
