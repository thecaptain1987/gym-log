import { useState } from 'react'
import { db, useHistory, useSettings } from '../lib/db'
import { FEELS } from '../lib/engine'
import { getExercise } from '../lib/exercises'
import { dayName } from '../lib/splits'
import { fmtDate, fmtNum, setCount, volume } from '../lib/stats'

export function History() {
  const history = useHistory()
  const { unit } = useSettings()
  const [open, setOpen] = useState<number | null>(null)
  if (!history) return null
  return (
    <div className="screen">
      <header className="top"><h1>History</h1></header>
      {history.length === 0 && <div className="empty">No workouts yet. Finish one on the Today tab and it'll show up here.</div>}
      <ul className="hist">
        {history.map(s => {
          const isOpen = open === s.id
          const mins = s.finishedAt ? Math.round((new Date(s.finishedAt).getTime() - new Date(s.date).getTime()) / 60000) : null
          return (
            <li key={s.id} className="card">
              <button className="hist-head" onClick={() => setOpen(isOpen ? null : s.id!)}>
                <span>
                  <b>{dayName(s.day)}</b>
                  <span className="muted small"> · {fmtDate(s.date)}</span>
                </span>
                <span className="muted small">{setCount(s)} sets · {Math.round(volume(s)).toLocaleString()}{unit}{mins != null && ` · ${mins}m`}</span>
              </button>
              {isOpen && (
                <div className="hist-body">
                  {s.entries.map((e, i) => (
                    <div key={i} className="hist-ex">
                      <b>{getExercise(e.exId).name}</b>
                      {e.feel && <span className="muted small"> {FEELS[e.feel - 1].emoji} {FEELS[e.feel - 1].label}</span>}
                      <div className="muted small">{e.sets.map(x => `${fmtNum(x.w ?? 0)}×${x.r}`).join('  ·  ')}</div>
                    </div>
                  ))}
                  {s.notes && <p className="note">📝 {s.notes}</p>}
                  <button className="btn tiny danger-ghost" onClick={() => confirm('Delete this workout permanently?') && db.sessions.delete(s.id!)}>Delete workout</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
