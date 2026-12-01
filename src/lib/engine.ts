/**
 * The planner. Plain rules, no AI, no network:
 *  - picks the next day in your split
 *  - fills each slot with an exercise, favouring ones you like and ones you did last time
 *    (so you can actually progress on them), never ones you've hidden
 *  - sets a target weight using "double progression": work up to the top of the rep range
 *    on every set, then add weight and start again at the bottom.
 */
import type { Entry, Rating, Session, Target } from './db'
import { GYM_EQUIPMENT, LIBRARY, SLOTS, customExercises, getExercise, type Exercise } from './exercises'
import { getSplit, type Split } from './splits'

export const FEELS = [
  { v: 1, label: 'Easy', emoji: '😎' },
  { v: 2, label: 'Good', emoji: '🙂' },
  { v: 3, label: 'Hard', emoji: '😤' },
  { v: 4, label: 'Brutal', emoji: '🥵' },
  { v: 5, label: 'Failed', emoji: '💀' },
]

export function repRange(slotId: string): [number, number] {
  if (slotId === 'abs') return [10, 20]
  if (['single_leg', 'glutes'].includes(slotId)) return [8, 12]
  const s = SLOTS[slotId]
  if (s?.kind === 'compound') return [6, 10]
  return [10, 15]
}

export function increment(ex: Exercise, unit: 'kg' | 'lb'): number {
  const kg = unit === 'kg'
  switch (ex.equipment) {
    case 'body only': return 0
    case 'dumbbell': return kg ? 2 : 5
    case 'kettlebells': return kg ? 4 : 10
    default: return kg ? 2.5 : 5
  }
}

const roundTo = (x: number, step: number) => (step > 0 ? Math.round(x / step) * step : Math.round(x * 2) / 2)
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''))

/** Past logged entries for an exercise, newest first (only ones with at least one finished set). */
export function pastEntries(exId: string, history: Session[]): { date: string; entry: Entry }[] {
  const out: { date: string; entry: Entry }[] = []
  for (const s of history)
    for (const e of s.entries)
      if (e.exId === exId && e.sets.some(x => x.done && x.r != null)) out.push({ date: s.date, entry: e })
  return out
}

function workingSets(e: Entry) {
  const done = e.sets.filter(s => s.done && s.r != null)
  const w = Math.max(0, ...done.map(s => s.w ?? 0))
  return { w, sets: done.filter(s => (s.w ?? 0) === w) }
}

export function suggest(exId: string, slotId: string, history: Session[], unit: 'kg' | 'lb'): Target {
  const [repMin, repMax] = repRange(slotId)
  const sets = 3
  const ex = getExercise(exId)
  const inc = increment(ex, unit)
  const past = pastEntries(exId, history)
  if (!past.length) {
    return {
      sets, repMin, repMax, w: null,
      note: inc === 0
        ? `First time. Do as many good reps as you can, up to ${repMax}.`
        : `First time. Pick a weight you could do about ${repMax} times with good form.`,
    }
  }
  const last = past[0].entry
  const { w, sets: working } = workingSets(last)
  const reps = working.map(s => s.r as number)
  const feel = last.feel ?? 2
  const hitTop = working.length >= Math.min(sets, last.target.sets) && reps.every(r => r >= repMax)
  const missed = reps.some(r => r < repMin)
  const lastStr = `Last time: ${fmt(w)}${unit} × ${reps.join(', ')}.`

  if (inc === 0) {
    if (hitTop) return { sets, repMin, repMax, w: w || null, note: `${lastStr} You've topped out. Add weight (belt/dumbbell) or slow the reps down.` }
    return { sets, repMin, repMax, w: w || null, note: `${lastStr} Beat at least one set.` }
  }

  if (hitTop && feel <= 3) {
    const jump = feel === 1 ? inc * 2 : inc
    return { sets, repMin, repMax, w: roundTo(w + jump, inc), note: `${lastStr} You hit ${repMax} on every set, so up ${fmt(jump)}${unit}. Aim for ${repMin}+ reps.` }
  }
  if (hitTop) {
    return { sets, repMin, repMax, w, note: `${lastStr} Top of the range but it felt brutal. Same weight; make it look easy.` }
  }
  if (missed) {
    const prev = past[1]?.entry
    const prevMissed = prev && workingSets(prev).w === w && workingSets(prev).sets.some(s => (s.r as number) < repMin)
    if (feel === 5 || prevMissed) {
      const down = Math.max(inc, roundTo(w * 0.9, inc))
      return { sets, repMin, repMax, w: down, note: `${lastStr} Fell short ${prevMissed ? 'twice' : 'and failed'}. Dropping to ${fmt(down)}${unit} to build back up.` }
    }
    return { sets, repMin, repMax, w, note: `${lastStr} Under ${repMin} on a set. Same weight; get every set to ${repMin}+.` }
  }
  return { sets, repMin, repMax, w, note: `${lastStr} Same weight; add a rep to at least one set.` }
}

export function nextDayId(split: Split, history: Session[]): string {
  const last = history.find(s => s.split === split.id && split.days.some(d => d.id === s.day))
  if (!last) return split.days[0].id
  const i = split.days.findIndex(d => d.id === last.day)
  return split.days[(i + 1) % split.days.length].id
}

/** Exercises that can fill a slot: the curated pool plus your custom ones, minus hidden. */
export function slotCandidates(slotId: string, ratings: Map<string, Rating>): string[] {
  const pool = [...(SLOTS[slotId]?.pool ?? []), ...customExercises().filter(c => c.slot === slotId).map(c => c.id)]
  return pool.filter(id => !ratings.get(id)?.hidden)
}

export function makeEntry(exId: string, slot: string, history: Session[], unit: 'kg' | 'lb'): Entry {
  const target = suggest(exId, slot, history, unit)
  return { exId, slot, target, sets: Array.from({ length: target.sets }, () => ({ w: target.w, r: null, done: false })) }
}

export function planDay(
  splitId: string,
  dayId: string,
  history: Session[],
  ratings: Map<string, Rating>,
  unit: 'kg' | 'lb',
  shuffle = false,
): Entry[] {
  const split = getSplit(splitId)
  const day = split.days.find(d => d.id === dayId) ?? split.days[0]
  const lastSame = history.find(s => s.day === day.id)
  const lastIds = new Set(lastSame?.entries.map(e => e.exId) ?? [])
  const used = new Set<string>()
  const entries: Entry[] = []
  for (const slot of day.slots) {
    const pool = SLOTS[slot]?.pool ?? []
    const cands = slotCandidates(slot, ratings).filter(id => !used.has(id))
    if (!cands.length) continue
    const score = (id: string) => {
      const vote = ratings.get(id)?.vote ?? 0
      const idx = pool.indexOf(id)
      const continuity = lastIds.has(id) ? (shuffle ? -4 : 5) : 0
      return vote * 4 + continuity - (idx < 0 ? 1 : idx * 0.4) + Math.random() * (shuffle ? 4 : 1.2)
    }
    const scored = cands.map(id => ({ id, s: score(id) }))
    const pick = scored.reduce((best, c) => (c.s > best.s ? c : best)).id
    used.add(pick)
    entries.push(makeEntry(pick, slot, history, unit))
  }
  return entries
}

/** Swap options: other exercises in the same slot first, then similar ones from the full library. */
export function alternatives(slotId: string, exclude: Set<string>, ratings: Map<string, Rating>) {
  const slot = SLOTS[slotId]
  const fromSlot = slotCandidates(slotId, ratings)
    .filter(id => !exclude.has(id))
    .sort((a, b) => (ratings.get(b)?.vote ?? 0) - (ratings.get(a)?.vote ?? 0))
    .map(getExercise)
  const inSlot = new Set(slot?.pool ?? [])
  const levelRank: Record<string, number> = { beginner: 0, intermediate: 1, expert: 2 }
  const similar = slot
    ? LIBRARY.filter(
        e =>
          !inSlot.has(e.id) && !exclude.has(e.id) && !ratings.get(e.id)?.hidden &&
          e.category === 'strength' && e.primary.includes(slot.muscle) &&
          (e.mechanic ?? 'isolation') === slot.kind && GYM_EQUIPMENT.has(e.equipment ?? ''),
      )
        .sort((a, b) => (ratings.get(b.id)?.vote ?? 0) - (ratings.get(a.id)?.vote ?? 0) || levelRank[a.level] - levelRank[b.level] || a.name.localeCompare(b.name))
        .slice(0, 25)
    : []
  return { fromSlot, similar }
}
