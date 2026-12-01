// Builds src/data/exercises.json from the public-domain free-exercise-db
// (https://github.com/yuhonas/free-exercise-db, Unlicense) and checks every
// exercise named in src/data/slots.json exists.
import fs from 'node:fs'
const src = JSON.parse(fs.readFileSync(new URL('./source-exercises.json', import.meta.url)))
const keepCats = new Set(['strength', 'powerlifting', 'olympic weightlifting', 'strongman', 'plyometrics', 'cardio'])
const out = src
  .filter(e => keepCats.has(e.category))
  .map(e => ({
    id: e.id, name: e.name, force: e.force, level: e.level, mechanic: e.mechanic,
    equipment: e.equipment, primary: e.primaryMuscles, secondary: e.secondaryMuscles,
    category: e.category, steps: e.instructions, images: e.images,
  }))
fs.writeFileSync(new URL('../src/data/exercises.json', import.meta.url), JSON.stringify(out))
const ids = new Set(out.map(e => e.id))
const slots = JSON.parse(fs.readFileSync(new URL('../src/data/slots.json', import.meta.url)))
let missing = 0
for (const [k, s] of Object.entries(slots)) for (const id of s.pool) if (!ids.has(id)) { missing++; console.log('MISSING', k, id) }
console.log(out.length, 'exercises written;', missing, 'missing slot ids')
