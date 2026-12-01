import { useMemo, useState } from 'react'
import { Sheet, ExerciseInfo } from './ui'
import { useRatings } from '../lib/db'
import { alternatives } from '../lib/engine'
import { SLOTS, allExercises, getExercise, titleCase, type Exercise } from '../lib/exercises'

/**
 * Pick an exercise. With `slot`: swap mode (same-slot options first, then similar).
 * Without: add mode (search the whole library).
 */
export function SwapSheet({
  slot, currentId, exclude, onPick, onClose,
}: {
  slot?: string
  currentId?: string
  exclude: Set<string>
  onPick: (exId: string, hideCurrent: boolean) => void
  onClose: () => void
}) {
  const ratings = useRatings()
  const [q, setQ] = useState('')
  const [hideCurrent, setHideCurrent] = useState(false)
  const [peek, setPeek] = useState<Exercise | null>(null)
  const alts = useMemo(() => (slot ? alternatives(slot, exclude, ratings) : null), [slot, exclude, ratings])
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    const words = t.split(/\s+/)
    return allExercises()
      .filter(e => !exclude.has(e.id) && words.every(w => (e.name + ' ' + e.primary.join(' ') + ' ' + (e.equipment ?? '')).toLowerCase().includes(w)))
      .slice(0, 40)
  }, [q, exclude])

  if (peek)
    return (
      <Sheet title={peek.name} onClose={() => setPeek(null)}>
        <ExerciseInfo ex={peek} />
        <div className="sticky-actions">
          <button className="btn ghost" onClick={() => setPeek(null)}>Back</button>
          <button className="btn primary" onClick={() => onPick(peek.id, hideCurrent)}>Use this</button>
        </div>
      </Sheet>
    )

  const Row = ({ e }: { e: Exercise }) => {
    const v = ratings.get(e.id)?.vote ?? 0
    return (
      <li className="pick-row">
        <button className="pick-main" onClick={() => onPick(e.id, hideCurrent)}>
          <span className="pick-name">{v === 1 && '👍 '}{v === -1 && '👎 '}{e.name}</span>
          <span className="muted small">{titleCase(e.equipment ?? '')} · {e.primary.map(titleCase).join(', ')}</span>
        </button>
        <button className="icon-btn" onClick={() => setPeek(e)} aria-label="Details">ⓘ</button>
      </li>
    )
  }

  return (
    <Sheet title={slot ? `Swap: ${SLOTS[slot]?.label ?? 'exercise'}` : 'Add exercise'} onClose={onClose}>
      {currentId && (
        <label className="check">
          <input type="checkbox" checked={hideCurrent} onChange={e => setHideCurrent(e.target.checked)} />
          <span>Don't suggest <b>{getExercise(currentId).name}</b> again</span>
        </label>
      )}
      <input className="search" placeholder="Search all exercises…" value={q} onChange={e => setQ(e.target.value)} />
      {q.trim() ? (
        <ul className="pick-list">{results.length ? results.map(e => <Row key={e.id} e={e} />) : <li className="empty small">Nothing found</li>}</ul>
      ) : alts ? (
        <>
          <h3 className="section">Same movement</h3>
          <ul className="pick-list">{alts.fromSlot.map(e => <Row key={e.id} e={e} />)}</ul>
          {alts.similar.length > 0 && (
            <>
              <h3 className="section">Similar ({titleCase(SLOTS[slot!].muscle)})</h3>
              <ul className="pick-list">{alts.similar.map(e => <Row key={e.id} e={e} />)}</ul>
            </>
          )}
        </>
      ) : (
        <p className="muted">Type to search the {allExercises().length} exercises in the library.</p>
      )}
    </Sheet>
  )
}
