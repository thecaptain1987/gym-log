import { useEffect, useState, type ReactNode } from 'react'
import { imageUrl, titleCase, type Exercise } from '../lib/exercises'
import { rate, useHistory, useRatings, useSettings } from '../lib/db'
import { exerciseSeries, fmtDate, fmtNum } from '../lib/stats'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}

export function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

export function VoteButtons({ exId }: { exId: string }) {
  const r = useRatings().get(exId)
  const vote = r?.vote ?? 0
  return (
    <span className="votes">
      <button className={`chip ${vote === 1 ? 'on good' : ''}`} onClick={() => rate(exId, { vote: vote === 1 ? 0 : 1 })} aria-label="Like">👍</button>
      <button className={`chip ${vote === -1 ? 'on bad' : ''}`} onClick={() => rate(exId, { vote: vote === -1 ? 0 : -1 })} aria-label="Dislike">👎</button>
    </span>
  )
}

export function ExerciseInfo({ ex }: { ex: Exercise }) {
  const history = useHistory() ?? []
  const { unit } = useSettings()
  const r = useRatings().get(ex.id)
  const series = exerciseSeries(ex.id, history)
  const best = series.reduce((a, b) => (b.e1rm > a.e1rm ? b : a), series[0])
  const last = series[series.length - 1]
  const [imgOk, setImgOk] = useState(true)
  return (
    <div className="ex-info">
      {ex.images.length > 0 && imgOk && (
        <div className="ex-imgs">
          {ex.images.slice(0, 2).map(p => (
            <img key={p} src={imageUrl(p)} alt="" loading="lazy" onError={() => setImgOk(false)} />
          ))}
        </div>
      )}
      <div className="tags">
        {ex.primary.map(m => <span key={m} className="tag strong">{titleCase(m)}</span>)}
        {ex.secondary.map(m => <span key={m} className="tag">{titleCase(m)}</span>)}
        {ex.equipment && <span className="tag">{titleCase(ex.equipment)}</span>}
        {ex.custom && <span className="tag">Custom</span>}
      </div>
      {last && (
        <div className="mini-stats">
          <div><b>{fmtNum(last.top)}{unit} × {last.reps}</b><span>last ({fmtDate(last.date)})</span></div>
          <div><b>{fmtNum(Math.round(best.e1rm))}{unit}</b><span>best est. 1-rep max</span></div>
          <div><b>{series.length}</b><span>sessions</span></div>
        </div>
      )}
      <div className="row gap">
        <VoteButtons exId={ex.id} />
        <button className={`chip ${r?.hidden ? 'on bad' : ''}`} onClick={() => rate(ex.id, { hidden: !r?.hidden })}>
          {r?.hidden ? 'Hidden from plans' : 'Never suggest'}
        </button>
      </div>
      {ex.steps.length > 0 && (
        <ol className="steps">{ex.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      )}
    </div>
  )
}

/** Simple responsive SVG line chart. */
export function LineChart({
  points, unit = '', height = 160, secondary,
}: {
  points: { x: number; y: number }[]
  unit?: string
  height?: number
  secondary?: { x: number; y: number }[]
}) {
  if (points.length === 0) return <div className="empty small">No data yet</div>
  const W = 340, H = height, pad = { l: 36, r: 10, t: 10, b: 22 }
  const all = [...points, ...(secondary ?? [])]
  const xs = all.map(p => p.x), ys = all.map(p => p.y)
  let x0 = Math.min(...xs), x1 = Math.max(...xs)
  if (x0 === x1) { x0 -= 86400000; x1 += 86400000 }
  let y0 = Math.min(...ys), y1 = Math.max(...ys)
  const span = y1 - y0 || Math.max(1, y1 * 0.1)
  y0 -= span * 0.15; y1 += span * 0.15
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r)
  const sy = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b)
  const path = (ps: { x: number; y: number }[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const ticks = [y0 + (y1 - y0) * 0.2, y0 + (y1 - y0) * 0.5, y0 + (y1 - y0) * 0.8]
  const d = (x: number) => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img">
      {ticks.map(t => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} className="grid" />
          <text x={pad.l - 4} y={sy(t) + 3} textAnchor="end" className="axis">{fmtNum(Math.round(t * 10) / 10)}</text>
        </g>
      ))}
      <text x={pad.l} y={H - 6} className="axis">{d(x0)}</text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="axis">{d(x1)}</text>
      {secondary && secondary.length > 1 && <path d={path(secondary)} className="line2" />}
      {points.length > 1 && <path d={path(points)} className="line" />}
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={points.length > 40 ? 1.5 : 3} className="dot">
          <title>{`${d(p.x)}: ${fmtNum(Math.round(p.y * 10) / 10)}${unit}`}</title>
        </circle>
      ))}
    </svg>
  )
}

export function Bars({ rows, max }: { rows: { label: string; a: number; b?: number }[]; max?: number }) {
  const m = max ?? Math.max(1, ...rows.flatMap(r => [r.a, r.b ?? 0]))
  return (
    <div className="bars">
      {rows.map(r => (
        <div key={r.label} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            {r.b != null && <span className="bar prev" style={{ width: `${(r.b / m) * 100}%` }} />}
            <span className="bar" style={{ width: `${(r.a / m) * 100}%` }} />
          </span>
          <span className="bar-val">{r.a}</span>
        </div>
      ))}
    </div>
  )
}
