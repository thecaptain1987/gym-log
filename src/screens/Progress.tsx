import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, useHistory, useSettings } from '../lib/db'
import { getExercise, titleCase } from '../lib/exercises'
import { daysAgo, exerciseSeries, fmtNum, setsPerMuscle } from '../lib/stats'
import { Bars, LineChart } from '../components/ui'

export function Progress() {
  const history = useHistory()
  const { unit } = useSettings()
  const weights = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), [])

  // Exercises you've logged, most-trained first.
  const exercises = useMemo(() => {
    const c = new Map<string, number>()
    for (const s of history ?? []) for (const e of s.entries) c.set(e.exId, (c.get(e.exId) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [history])
  const [exId, setExId] = useState<string>('')
  const selected = exId || exercises[0]

  if (!history) return null
  if (history.length === 0)
    return (
      <div className="screen">
        <header className="top"><h1>Progress</h1></header>
        <div className="empty">Log a few workouts and your strength charts, weekly volume and records will appear here.</div>
      </div>
    )

  const series = selected ? exerciseSeries(selected, history) : []
  const first = series[0], last = series[series.length - 1]
  const change = first && last && first.e1rm ? ((last.e1rm - first.e1rm) / first.e1rm) * 100 : 0

  const thisWeek = setsPerMuscle(history, daysAgo(6), daysAgo(-1))
  const lastWeek = setsPerMuscle(history, daysAgo(13), daysAgo(6))
  const muscles = [...new Set([...thisWeek.keys(), ...lastWeek.keys()])].sort((a, b) => (thisWeek.get(b) ?? 0) - (thisWeek.get(a) ?? 0))

  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = daysAgo(7 * (8 - i) - 1), to = daysAgo(7 * (7 - i) - 1)
    return history.filter(s => { const d = new Date(s.date); return d >= from && d < to }).length
  })
  const sessions30 = history.filter(s => new Date(s.date) >= daysAgo(29)).length

  const w = weights ?? []
  const wChange = w.length > 1 ? w[w.length - 1].value - w[0].value : null

  return (
    <div className="screen">
      <header className="top"><h1>Progress</h1></header>

      <div className="mini-stats">
        <div><b>{history.length}</b><span>workouts</span></div>
        <div><b>{sessions30}</b><span>last 30 days</span></div>
        <div><b>{(weeks.slice(-4).reduce((a, b) => a + b, 0) / 4).toFixed(1)}</b><span>per week (4wk avg)</span></div>
      </div>

      <section className="card">
        <h2>Strength</h2>
        <select value={selected} onChange={e => setExId(e.target.value)}>
          {exercises.map(id => <option key={id} value={id}>{getExercise(id).name}</option>)}
        </select>
        <LineChart unit={unit} points={series.map(p => ({ x: new Date(p.date).getTime(), y: p.e1rm }))} secondary={series.map(p => ({ x: new Date(p.date).getTime(), y: p.top }))} />
        <p className="legend"><span className="key k1" /> estimated 1-rep max <span className="key k2" /> heaviest set</p>
        {series.length > 1 && (
          <p className={change >= 0 ? 'good-text' : 'bad-text'}>
            {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% since {new Date(first.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            <span className="muted"> ({fmtNum(Math.round(first.e1rm))} → {fmtNum(Math.round(last.e1rm))}{unit})</span>
          </p>
        )}
      </section>

      <section className="card">
        <h2>Sets per muscle · this week</h2>
        <p className="muted small">Faded bar = last week. Roughly 10–20 hard sets a week per muscle is a solid target for growth.</p>
        {muscles.length ? <Bars rows={muscles.map(m => ({ label: titleCase(m), a: thisWeek.get(m) ?? 0, b: lastWeek.get(m) ?? 0 }))} /> : <div className="empty small">Nothing in the last 2 weeks</div>}
      </section>

      <section className="card">
        <h2>Workouts per week</h2>
        <Bars rows={weeks.map((n, i) => ({ label: i === 7 ? 'This wk' : `${7 - i}w ago`, a: n }))} />
      </section>

      <section className="card">
        <h2>Body weight</h2>
        <LineChart unit={unit} points={w.map(x => ({ x: new Date(x.date).getTime(), y: x.value }))} />
        {wChange != null && <p className="muted">{wChange >= 0 ? '+' : ''}{fmtNum(Math.round(wChange * 10) / 10)}{unit} since you started logging</p>}
      </section>
    </div>
  )
}
