import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, rate, useHistory, useRatings, useSettings, type Entry, type Session } from '../lib/db'
import { FEELS, makeEntry, nextDayId, planDay } from '../lib/engine'
import { SLOTS, getExercise, slotFor } from '../lib/exercises'
import { getSplit, dayName } from '../lib/splits'
import { fmtNum, prsIn, setCount, volume } from '../lib/stats'
import { ExerciseInfo, Sheet, VoteButtons } from '../components/ui'
import { SwapSheet } from '../components/SwapSheet'
import { NumInput } from '../components/NumInput'

type PickState = { mode: 'swap'; index: number } | { mode: 'add' } | null

export function Today({ onRest, onSettings }: { onRest: (secs: number) => void; onSettings: () => void }) {
  const active = useLiveQuery(async () => (await db.sessions.where('status').equals('active').first()) ?? null, [])
  const [summaryId, setSummaryId] = useState<number | null>(null)
  const activeId = active ? active.id : active
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [activeId])
  if (active === undefined) return null
  return (
    <>
      {active ? (
        <Workout key={active.id} initial={active} onRest={onRest} onFinished={id => setSummaryId(id)} />
      ) : (
        <PlanPreview onSettings={onSettings} />
      )}
      {summaryId != null && <Summary id={summaryId} onClose={() => setSummaryId(null)} />}
    </>
  )
}

/* ---------------- Before the gym: today's plan ---------------- */

function PlanPreview({ onSettings }: { onSettings: () => void }) {
  const settings = useSettings()
  const history = useHistory()
  const ratings = useRatings()
  const split = getSplit(settings.split)
  const [dayId, setDayId] = useState<string | null>(null)
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [nonce, setNonce] = useState(0)
  const [pick, setPick] = useState<PickState>(null)
  const [info, setInfo] = useState<string | null>(null)
  const ready = history !== undefined

  const effectiveDay = dayId && split.days.some(d => d.id === dayId) ? dayId : ready ? nextDayId(split, history) : null

  useEffect(() => {
    if (!ready || !effectiveDay) return
    setEntries(planDay(split.id, effectiveDay, history, ratings, settings.unit, nonce > 0))
    // Only re-plan when the day/split changes or you hit shuffle — not on every rating tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, split.id, effectiveDay, nonce, settings.unit])

  if (!ready || !entries || !effectiveDay) return null
  const lastSession = history[0]
  const daysSince = lastSession ? Math.floor((Date.now() - new Date(lastSession.date).getTime()) / 86400000) : null

  const start = async () => {
    await db.sessions.add({ date: new Date().toISOString(), split: split.id, day: effectiveDay, status: 'active', entries })
  }
  const exclude = new Set(entries.map(e => e.exId))

  return (
    <div className="screen">
      <header className="top">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{dayName(effectiveDay)} day</h1>
        </div>
        <button className="icon-btn" onClick={onSettings} aria-label="Settings">⚙︎</button>
      </header>

      <p className="muted">
        {split.name}
        {daysSince != null && ` · last session ${daysSince === 0 ? 'today' : daysSince === 1 ? 'yesterday' : `${daysSince} days ago`} (${dayName(lastSession!.day)})`}
      </p>

      <div className="chips scroll-x">
        {split.days.map(d => (
          <button key={d.id} className={`chip ${d.id === effectiveDay ? 'on' : ''}`} onClick={() => setDayId(d.id)}>{d.name}</button>
        ))}
      </div>

      <ul className="plan">
        {entries.map((e, i) => {
          const ex = getExercise(e.exId)
          return (
            <li key={e.exId + i} className="card plan-item">
              <div className="plan-main" onClick={() => setInfo(e.exId)}>
                <span className="slot-label">{SLOTS[e.slot]?.label}</span>
                <b>{ex.name}</b>
                <span className="target">
                  {e.target.sets} × {e.target.repMin}–{e.target.repMax}
                  {e.target.w != null && ` @ ${fmtNum(e.target.w)}${settings.unit}`}
                </span>
                <span className="note">{e.target.note}</span>
              </div>
              <div className="plan-actions">
                <button className="icon-btn" onClick={() => setPick({ mode: 'swap', index: i })} aria-label="Swap">⇄</button>
                <button className="icon-btn" onClick={() => setEntries(entries.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="row gap">
        <button className="btn ghost" onClick={() => setPick({ mode: 'add' })}>+ Add exercise</button>
        <button className="btn ghost" onClick={() => setNonce(n => n + 1)}>🔀 Shuffle</button>
      </div>
      <button className="btn primary big" onClick={start}>Start workout</button>

      {pick && (
        <SwapSheet
          slot={pick.mode === 'swap' ? entries[pick.index].slot : undefined}
          currentId={pick.mode === 'swap' ? entries[pick.index].exId : undefined}
          exclude={exclude}
          onClose={() => setPick(null)}
          onPick={(id, hide) => {
            if (pick.mode === 'swap') {
              const old = entries[pick.index]
              if (hide) rate(old.exId, { hidden: true })
              const next = [...entries]
              next[pick.index] = makeEntry(id, old.slot, history, settings.unit)
              setEntries(next)
            } else {
              setEntries([...entries, makeEntry(id, slotFor(getExercise(id)), history, settings.unit)])
            }
            setPick(null)
          }}
        />
      )}
      {info && (
        <Sheet title={getExercise(info).name} onClose={() => setInfo(null)}>
          <ExerciseInfo ex={getExercise(info)} />
        </Sheet>
      )}
    </div>
  )
}

/* ---------------- In the gym: logging ---------------- */

function Workout({ initial, onRest, onFinished }: { initial: Session; onRest: (s: number) => void; onFinished: (id: number) => void }) {
  const settings = useSettings()
  const history = useHistory() ?? []
  const [s, setS] = useState<Session>(initial)
  const [pick, setPick] = useState<PickState>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const saveTimer = useRef<number>(undefined)

  // Save to the device shortly after every change.
  useEffect(() => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => db.sessions.put(s), 250)
  }, [s])
  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - new Date(s.date).getTime()) / 1000)), 1000)
    return () => clearInterval(t)
  }, [s.date])

  const edit = (fn: (draft: Session) => void) =>
    setS(prev => {
      const d = structuredClone(prev)
      fn(d)
      return d
    })

  const totalSets = s.entries.reduce((t, e) => t + e.sets.length, 0)
  const doneCount = s.entries.reduce((t, e) => t + e.sets.filter(x => x.done).length, 0)

  const finish = async () => {
    if (doneCount === 0) {
      if (confirm('No sets ticked off. Discard this workout?')) await db.sessions.delete(s.id!)
      return
    }
    const final: Session = {
      ...s,
      status: 'done',
      finishedAt: new Date().toISOString(),
      entries: s.entries.map(e => ({ ...e, sets: e.sets.filter(x => x.done) })).filter(e => e.sets.length),
    }
    window.clearTimeout(saveTimer.current)
    await db.sessions.put(final)
    onRest(0)
    onFinished(final.id!)
  }

  const discard = async () => {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return
    window.clearTimeout(saveTimer.current)
    await db.sessions.delete(s.id!)
    onRest(0)
  }

  const mm = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`

  return (
    <div className="screen">
      <header className="top">
        <div>
          <p className="eyebrow">In progress · {mm}</p>
          <h1>{dayName(s.day)} day</h1>
        </div>
        <span className="progress-pill">{doneCount}/{totalSets} sets</span>
      </header>

      {s.entries.map((e, i) => {
        const ex = getExercise(e.exId)
        const kind = SLOTS[e.slot]?.kind ?? 'isolation'
        return (
          <section key={e.exId + i} className="card ex-card">
            <div className="ex-head">
              <button className="ex-name" onClick={() => setInfo(e.exId)}>{ex.name} <span className="muted">ⓘ</span></button>
              <div className="row">
                <button className="icon-btn" onClick={() => setPick({ mode: 'swap', index: i })} aria-label="Swap">⇄</button>
                <button className="icon-btn" aria-label="Remove exercise" onClick={() => confirm(`Remove ${ex.name}?`) && edit(d => { d.entries.splice(i, 1) })}>✕</button>
              </div>
            </div>
            <p className="target">
              Target {e.target.sets} × {e.target.repMin}–{e.target.repMax}
              {e.target.w != null && ` @ ${fmtNum(e.target.w)}${settings.unit}`}
            </p>
            <p className="note">{e.target.note}</p>

            <div className="set-grid">
              <span className="muted small">Set</span>
              <span className="muted small">{settings.unit}</span>
              <span className="muted small">Reps</span>
              <span />
              {e.sets.map((set, j) => (
                <div key={j} className={`set-row ${set.done ? 'done' : ''}`}>
                  <span className="set-n">{j + 1}</span>
                  <NumInput label={`Set ${j + 1} weight`} decimal value={set.w} placeholder="–" onChange={v => edit(d => {
                    d.entries[i].sets[j].w = v
                    // Carry the weight down to later sets you haven't done yet.
                    for (let k = j + 1; k < d.entries[i].sets.length; k++) if (!d.entries[i].sets[k].done) d.entries[i].sets[k].w = v
                  })} />
                  <NumInput label={`Set ${j + 1} reps`} value={set.r} placeholder={`${e.target.repMin}-${e.target.repMax}`} onChange={v => edit(d => { d.entries[i].sets[j].r = v })} />
                  <button
                    className={`tick ${set.done ? 'on' : ''}`}
                    aria-label={set.done ? 'Undo set' : 'Done'}
                    onClick={() => {
                      const nowDone = !set.done
                      edit(d => {
                        const x = d.entries[i].sets[j]
                        x.done = nowDone
                        if (nowDone && x.r == null) x.r = d.entries[i].sets[j - 1]?.r ?? e.target.repMax
                      })
                      if (nowDone) onRest(kind === 'compound' ? settings.restCompound : settings.restIsolation)
                    }}
                  >✓</button>
                </div>
              ))}
            </div>
            <div className="row gap small-gap">
              <button className="btn tiny" onClick={() => edit(d => { const last = d.entries[i].sets.at(-1); d.entries[i].sets.push({ w: last?.w ?? e.target.w, r: null, done: false }) })}>+ Set</button>
              {e.sets.length > 1 && <button className="btn tiny ghost" onClick={() => edit(d => { d.entries[i].sets.pop() })}>− Set</button>}
            </div>

            <div className="feel">
              <span className="muted small">How did it feel?</span>
              <div className="chips">
                {FEELS.map(f => (
                  <button key={f.v} className={`chip ${e.feel === f.v ? 'on' : ''}`} onClick={() => edit(d => { d.entries[i].feel = d.entries[i].feel === f.v ? undefined : f.v })}>
                    {f.emoji} {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="row between">
              <span className="muted small">Like this exercise?</span>
              <VoteButtons exId={e.exId} />
            </div>
          </section>
        )
      })}

      <button className="btn ghost" onClick={() => setPick({ mode: 'add' })}>+ Add exercise</button>
      <textarea className="notes" placeholder="Session notes (sleep, energy, niggles…)" value={s.notes ?? ''} onChange={ev => edit(d => { d.notes = ev.target.value })} />
      <button className="btn primary big" onClick={finish}>Finish workout</button>
      <button className="btn danger-ghost" onClick={discard}>Discard workout</button>

      {pick && (
        <SwapSheet
          slot={pick.mode === 'swap' ? s.entries[pick.index].slot : undefined}
          currentId={pick.mode === 'swap' ? s.entries[pick.index].exId : undefined}
          exclude={new Set(s.entries.map(e => e.exId))}
          onClose={() => setPick(null)}
          onPick={(id, hide) => {
            if (pick.mode === 'swap') {
              const old = s.entries[pick.index]
              if (hide) rate(old.exId, { hidden: true })
              edit(d => { d.entries[pick.index] = makeEntry(id, old.slot, history, settings.unit) })
            } else {
              edit(d => { d.entries.push(makeEntry(id, slotFor(getExercise(id)), history, settings.unit)) })
            }
            setPick(null)
          }}
        />
      )}
      {info && (
        <Sheet title={getExercise(info).name} onClose={() => setInfo(null)}>
          <ExerciseInfo ex={getExercise(info)} />
        </Sheet>
      )}
    </div>
  )
}

/* ---------------- After: summary ---------------- */

function Summary({ id, onClose }: { id: number; onClose: () => void }) {
  const session = useLiveQuery(() => db.sessions.get(id), [id])
  const history = useHistory()
  const { unit } = useSettings()
  const prs = useMemo(() => (session && history ? prsIn(session, history) : []), [session, history])
  if (!session || !history) return null
  const mins = session.finishedAt ? Math.round((new Date(session.finishedAt).getTime() - new Date(session.date).getTime()) / 60000) : 0
  return (
    <Sheet title="Workout done 💪" onClose={onClose}>
      <div className="mini-stats">
        <div><b>{mins} min</b><span>duration</span></div>
        <div><b>{setCount(session)}</b><span>sets</span></div>
        <div><b>{Math.round(volume(session)).toLocaleString()}</b><span>{unit} lifted</span></div>
      </div>
      {prs.length > 0 ? (
        <>
          <h3 className="section">New personal bests 🏆</h3>
          <ul className="list">
            {prs.map(p => (
              <li key={p.exId}>
                <b>{getExercise(p.exId).name}</b>
                <span className="muted">
                  {p.kind === 'weight' ? `Heaviest: ${fmtNum(p.value)}${unit} (was ${fmtNum(p.prev)})` : `Est. 1RM: ${fmtNum(Math.round(p.value))}${unit} (was ${fmtNum(Math.round(p.prev))})`}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">No new records this time. Consistency is what builds them.</p>
      )}
      <p className="muted small">Next session's targets have been updated from what you logged.</p>
      <button className="btn primary big" onClick={onClose}>Nice</button>
    </Sheet>
  )
}
