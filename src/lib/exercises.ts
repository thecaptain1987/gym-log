import raw from '../data/exercises.json'
import slotsRaw from '../data/slots.json'
import type { CustomExercise } from './db'

export type Exercise = {
  id: string
  name: string
  force: string | null
  level: string
  mechanic: string | null
  equipment: string | null
  primary: string[]
  secondary: string[]
  category: string
  steps: string[]
  images: string[]
  custom?: boolean
  slot?: string
}

export type Slot = { label: string; muscle: string; kind: 'compound' | 'isolation'; pool: string[] }

export const LIBRARY = raw as Exercise[]
export const SLOTS = slotsRaw as Record<string, Slot>

/** Equipment you'd find in a commercial gym (used when looking for alternatives). */
export const GYM_EQUIPMENT = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'e-z curl bar', 'body only', 'kettlebells'])

export const MUSCLES = [
  'chest', 'shoulders', 'triceps', 'lats', 'middle back', 'lower back', 'traps', 'biceps', 'forearms',
  'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'abdominals', 'neck',
]

const builtIn = new Map(LIBRARY.map(e => [e.id, e]))
let customMap = new Map<string, Exercise>()

/** Called by App whenever the custom exercise table changes. */
export function registerCustom(list: CustomExercise[]) {
  customMap = new Map(
    list.map(c => [
      c.id,
      {
        id: c.id, name: c.name, force: null, level: 'custom', mechanic: c.mechanic, equipment: c.equipment,
        primary: c.primary, secondary: [], category: 'strength', steps: [], images: [], custom: true, slot: c.slot,
      },
    ]),
  )
}

export const customExercises = () => [...customMap.values()]

export function getExercise(id: string): Exercise {
  return (
    builtIn.get(id) ??
    customMap.get(id) ?? {
      id, name: id.replace(/_/g, ' '), force: null, level: '', mechanic: null, equipment: null,
      primary: [], secondary: [], category: 'strength', steps: [], images: [],
    }
  )
}

export const allExercises = () => [...LIBRARY, ...customMap.values()]

export const imageUrl = (path: string) =>
  `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${path}`

/** Best-guess slot for an exercise that wasn't picked by the planner (e.g. added from search). */
export function slotFor(ex: Exercise): string {
  if (ex.slot) return ex.slot
  for (const [id, s] of Object.entries(SLOTS)) if (s.pool.includes(ex.id)) return id
  const kind = ex.mechanic === 'compound' ? 'compound' : 'isolation'
  const muscle = ex.primary[0]
  const match =
    Object.entries(SLOTS).find(([, s]) => s.muscle === muscle && s.kind === kind) ??
    Object.entries(SLOTS).find(([, s]) => s.muscle === muscle)
  return match ? match[0] : kind === 'compound' ? 'horizontal_press' : 'biceps'
}

export const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase())
