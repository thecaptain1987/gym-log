import Dexie, { type Table } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'

/** One set as logged. `w` is in the user's chosen unit. */
export type SetLog = { w: number | null; r: number | null; done: boolean }

/** What the planner suggested for an exercise. */
export type Target = { sets: number; repMin: number; repMax: number; w: number | null; note: string }

/** One exercise inside a session. `feel`: 1 easy … 5 couldn't finish. */
export type Entry = { exId: string; slot: string; target: Target; sets: SetLog[]; feel?: number; note?: string }

export type Session = {
  id?: number
  date: string // ISO timestamp when started
  finishedAt?: string
  split: string
  day: string
  status: 'active' | 'done'
  entries: Entry[]
  notes?: string
}

/** vote: 1 like, 0 neutral, -1 dislike. hidden: never suggest. */
export type Rating = { exId: string; vote: number; hidden: boolean }
export type BodyWeight = { id?: number; date: string; value: number }
export type Photo = { id?: number; date: string; blob: Blob; note?: string }
export type CustomExercise = {
  id: string
  name: string
  slot: string
  equipment: string
  mechanic: 'compound' | 'isolation'
  primary: string[]
}
export type SettingRow = { key: string; value: unknown }

class GymDB extends Dexie {
  sessions!: Table<Session, number>
  ratings!: Table<Rating, string>
  bodyweight!: Table<BodyWeight, number>
  photos!: Table<Photo, number>
  custom!: Table<CustomExercise, string>
  settings!: Table<SettingRow, string>

  constructor() {
    super('gym-log')
    this.version(1).stores({
      sessions: '++id, date, status, day',
      ratings: 'exId',
      bodyweight: '++id, date',
      photos: '++id, date',
      custom: 'id',
      settings: 'key',
    })
  }
}

export const db = new GymDB()

export type Settings = {
  split: string
  unit: 'kg' | 'lb'
  restCompound: number
  restIsolation: number
}

export const DEFAULT_SETTINGS: Settings = { split: 'ppl', unit: 'kg', restCompound: 120, restIsolation: 75 }

export function useSettings(): Settings {
  const rows = useLiveQuery(() => db.settings.toArray(), [])
  const s = { ...DEFAULT_SETTINGS }
  for (const r of rows ?? []) (s as Record<string, unknown>)[r.key] = r.value
  return s
}

export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value })

export function useRatings(): Map<string, Rating> {
  const rows = useLiveQuery(() => db.ratings.toArray(), [])
  return new Map((rows ?? []).map(r => [r.exId, r]))
}

export async function rate(exId: string, patch: Partial<Omit<Rating, 'exId'>>) {
  const cur = (await db.ratings.get(exId)) ?? { exId, vote: 0, hidden: false }
  await db.ratings.put({ ...cur, ...patch })
}

/** Completed sessions, newest first. */
export function useHistory(): Session[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.sessions.where('status').equals('done').toArray()
    return all.sort((a, b) => b.date.localeCompare(a.date))
  }, [])
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
