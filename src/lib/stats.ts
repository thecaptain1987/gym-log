import type { Entry, Session } from './db'
import { SLOTS, getExercise } from './exercises'

/** Estimated one-rep max (Epley). */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30))

export const doneSets = (e: Entry) => e.sets.filter(s => s.done && s.r != null)

export function bestE1rm(e: Entry) {
  return Math.max(0, ...doneSets(e).map(s => e1rm(s.w ?? 0, s.r ?? 0)))
}

export const volume = (s: Session) =>
  s.entries.reduce((t, e) => t + doneSets(e).reduce((a, x) => a + (x.w ?? 0) * (x.r ?? 0), 0), 0)

export const setCount = (s: Session) => s.entries.reduce((t, e) => t + doneSets(e).length, 0)

export function exerciseSeries(exId: string, history: Session[]) {
  const pts: { date: string; e1rm: number; top: number; reps: number }[] = []
  for (const s of [...history].reverse()) {
    for (const e of s.entries) {
      if (e.exId !== exId) continue
      const ds = doneSets(e)
      if (!ds.length) continue
      const top = ds.reduce((a, b) => ((b.w ?? 0) > (a.w ?? 0) ? b : a))
      pts.push({ date: s.date, e1rm: bestE1rm(e), top: top.w ?? 0, reps: top.r ?? 0 })
    }
  }
  return pts
}

/** Personal records set in `session` compared to everything before it. */
export function prsIn(session: Session, history: Session[]) {
  const earlier = history.filter(h => h.id !== session.id && h.date < session.date)
  const out: { exId: string; kind: 'weight' | 'e1rm'; value: number; prev: number }[] = []
  for (const e of session.entries) {
    const ds = doneSets(e)
    if (!ds.length) continue
    let prevW = 0, prevE = 0, seen = false
    for (const h of earlier)
      for (const x of h.entries)
        if (x.exId === e.exId && doneSets(x).length) {
          seen = true
          prevW = Math.max(prevW, ...doneSets(x).map(s => s.w ?? 0))
          prevE = Math.max(prevE, bestE1rm(x))
        }
    if (!seen) continue
    const w = Math.max(...ds.map(s => s.w ?? 0))
    const be = bestE1rm(e)
    if (w > prevW && w > 0) out.push({ exId: e.exId, kind: 'weight', value: w, prev: prevW })
    else if (be > prevE + 0.01 && be > 0) out.push({ exId: e.exId, kind: 'e1rm', value: be, prev: prevE })
  }
  return out
}

export function muscleOf(e: Entry) {
  return SLOTS[e.slot]?.muscle ?? getExercise(e.exId).primary[0] ?? 'other'
}

/** Hard sets per muscle in [from, to). */
export function setsPerMuscle(history: Session[], from: Date, to: Date) {
  const m = new Map<string, number>()
  for (const s of history) {
    const d = new Date(s.date)
    if (d < from || d >= to) continue
    for (const e of s.entries) m.set(muscleOf(e), (m.get(muscleOf(e)) ?? 0) + doneSets(e).length)
  }
  return m
}

export const daysAgo = (n: number) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(iso).toLocaleDateString(undefined, opts)

export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''))
