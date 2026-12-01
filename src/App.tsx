import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './lib/db'
import { registerCustom } from './lib/exercises'
import { Today } from './screens/Today'
import { History } from './screens/History'
import { Progress } from './screens/Progress'
import { Body } from './screens/Body'
import { Library } from './screens/Library'
import { Settings } from './screens/Settings'

const TABS = [
  { id: 'today', label: 'Today', icon: '🏋️' },
  { id: 'history', label: 'History', icon: '📅' },
  { id: 'progress', label: 'Progress', icon: '📈' },
  { id: 'body', label: 'Body', icon: '⚖️' },
  { id: 'library', label: 'Exercises', icon: '📚' },
] as const
type Tab = (typeof TABS)[number]['id']

const readTab = (): Tab => {
  const h = location.hash.slice(1)
  return (TABS.some(t => t.id === h) ? h : 'today') as Tab
}

export default function App() {
  const [tab, setTab] = useState<Tab>(readTab)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const custom = useLiveQuery(() => db.custom.toArray(), [])
  if (custom) registerCustom(custom)

  useEffect(() => {
    const on = () => { setTab(readTab()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  const rest = useRestTimer()

  if (!custom) return null
  return (
    <div className="app">
      <main>
        {tab === 'today' && <Today onRest={rest.start} onSettings={() => setSettingsOpen(true)} />}
        {tab === 'history' && <History />}
        {tab === 'progress' && <Progress />}
        {tab === 'body' && <Body />}
        {tab === 'library' && <Library />}
      </main>
      {rest.remaining != null && (
        <div className={`rest-bar ${rest.remaining <= 0 ? 'over' : ''}`}>
          <span>Rest</span>
          <b>{rest.remaining <= 0 ? 'Go!' : `${Math.floor(rest.remaining / 60)}:${String(rest.remaining % 60).padStart(2, '0')}`}</b>
          <button className="chip" onClick={() => rest.add(30)}>+30s</button>
          <button className="chip" onClick={() => rest.start(0)}>Skip</button>
        </div>
      )}
      <nav className="tabs">
        {TABS.map(t => (
          <a key={t.id} href={`#${t.id}`} className={tab === t.id ? 'on' : ''}>
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}

/** Countdown that survives the screen locking (it's based on an end time, not ticks). */
function useRestTimer() {
  const [endsAt, setEndsAt] = useState<number | null>(() => {
    try { const v = Number(localStorage.getItem('restEndsAt')); return v > Date.now() ? v : null } catch { return null }
  })
  const [now, setNow] = useState(Date.now())
  const audio = useRef<AudioContext | null>(null)
  const beeped = useRef(false)

  useEffect(() => {
    if (endsAt == null) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [endsAt])

  const remaining = endsAt == null ? null : Math.ceil((endsAt - now) / 1000)

  useEffect(() => {
    if (remaining == null || remaining > 0 || beeped.current) return
    beeped.current = true
    navigator.vibrate?.([250, 120, 250])
    const ctx = audio.current
    if (ctx) {
      for (const [i, f] of [880, 1175].entries()) {
        const o = ctx.createOscillator(), g = ctx.createGain()
        o.frequency.value = f
        g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.2)
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.2 + 0.18)
        o.connect(g).connect(ctx.destination)
        o.start(ctx.currentTime + i * 0.2)
        o.stop(ctx.currentTime + i * 0.2 + 0.2)
      }
    }
    const hide = setTimeout(() => setEndsAt(null), 5000)
    return () => clearTimeout(hide)
  }, [remaining])

  useEffect(() => {
    try { endsAt ? localStorage.setItem('restEndsAt', String(endsAt)) : localStorage.removeItem('restEndsAt') } catch { /* ignore */ }
  }, [endsAt])

  return {
    remaining,
    start: (secs: number) => {
      // Audio must be unlocked by a tap (iPhone rule) — this runs inside the tap on ✓.
      try { audio.current ??= new AudioContext(); audio.current.resume() } catch { /* no audio */ }
      beeped.current = false
      setNow(Date.now())
      setEndsAt(secs > 0 ? Date.now() + secs * 1000 : null)
    },
    add: (secs: number) => {
      beeped.current = false
      setEndsAt(e => (e ? Math.max(e, Date.now()) + secs * 1000 : e))
    },
  }
}
