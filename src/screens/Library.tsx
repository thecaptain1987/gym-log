import { useMemo, useState } from 'react'
import { db, useRatings } from '../lib/db'
import { MUSCLES, SLOTS, allExercises, getExercise, titleCase, type Exercise } from '../lib/exercises'
import { ExerciseInfo, Sheet } from '../components/ui'

type Filter = 'all' | 'liked' | 'disliked' | 'hidden' | 'custom'

export function Library() {
  const ratings = useRatings()
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<Exercise | null>(null)
  const [adding, setAdding] = useState(false)

  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return allExercises().filter(e => {
      const r = ratings.get(e.id)
      if (filter === 'liked' && r?.vote !== 1) return false
      if (filter === 'disliked' && r?.vote !== -1) return false
      if (filter === 'hidden' && !r?.hidden) return false
      if (filter === 'custom' && !e.custom) return false
      if (muscle && !e.primary.includes(muscle)) return false
      const hay = (e.name + ' ' + (e.equipment ?? '')).toLowerCase()
      return words.every(w => hay.includes(w))
    })
  }, [q, muscle, filter, ratings])

  return (
    <div className="screen">
      <header className="top">
        <h1>Exercises</h1>
        <button className="btn tiny" onClick={() => setAdding(true)}>+ Custom</button>
      </header>
      <input className="search" placeholder={`Search ${allExercises().length} exercises…`} value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips scroll-x">
        {(['all', 'liked', 'disliked', 'hidden', 'custom'] as Filter[]).map(f => (
          <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{titleCase(f)}</button>
        ))}
      </div>
      <select value={muscle} onChange={e => setMuscle(e.target.value)}>
        <option value="">All muscles</option>
        {MUSCLES.map(m => <option key={m} value={m}>{titleCase(m)}</option>)}
      </select>
      <p className="muted small">{list.length} shown. 👍 makes the planner pick an exercise more often, 👎 less, and hidden never.</p>
      <ul className="pick-list">
        {list.slice(0, 150).map(e => {
          const r = ratings.get(e.id)
          return (
            <li key={e.id} className="pick-row">
              <button className="pick-main" onClick={() => setOpen(e)}>
                <span className="pick-name">
                  {r?.vote === 1 && '👍 '}{r?.vote === -1 && '👎 '}{r?.hidden && '🚫 '}{e.name}
                </span>
                <span className="muted small">{titleCase(e.equipment ?? '–')} · {e.primary.map(titleCase).join(', ')}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {list.length > 150 && <p className="muted small center">Showing first 150. Search to narrow it down.</p>}

      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <ExerciseInfo ex={open} />
          {open.custom && (
            <button className="btn danger-ghost" onClick={async () => { if (confirm('Delete this custom exercise?')) { await db.custom.delete(open.id); setOpen(null) } }}>
              Delete custom exercise
            </button>
          )}
        </Sheet>
      )}
      {adding && <AddCustom onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddCustom({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [slot, setSlot] = useState('horizontal_press')
  const [equipment, setEquipment] = useState('machine')
  const save = async () => {
    if (!name.trim()) return
    const s = SLOTS[slot]
    await db.custom.put({ id: `custom_${Date.now()}`, name: name.trim(), slot, equipment, mechanic: s.kind, primary: [s.muscle] })
    onClose()
  }
  return (
    <Sheet title="Add your own exercise" onClose={onClose}>
      <label className="field">Name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Hammer Strength Row" autoFocus /></label>
      <label className="field">
        What does it replace / train?
        <select value={slot} onChange={e => setSlot(e.target.value)}>
          {Object.entries(SLOTS).map(([id, s]) => <option key={id} value={id}>{s.label} ({titleCase(s.muscle)})</option>)}
        </select>
      </label>
      <label className="field">
        Equipment
        <select value={equipment} onChange={e => setEquipment(e.target.value)}>
          {['machine', 'cable', 'barbell', 'dumbbell', 'e-z curl bar', 'kettlebells', 'body only', 'other'].map(x => <option key={x} value={x}>{titleCase(x)}</option>)}
        </select>
      </label>
      <p className="muted small">It'll be offered in plans and swaps for "{SLOTS[slot].label}". Examples there: {SLOTS[slot].pool.slice(0, 3).map(id => getExercise(id).name).join(', ')}.</p>
      <button className="btn primary big" onClick={save} disabled={!name.trim()}>Save</button>
    </Sheet>
  )
}
