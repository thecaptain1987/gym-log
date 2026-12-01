import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, todayISO, useSettings, type Photo } from '../lib/db'
import { fmtDate, fmtNum } from '../lib/stats'
import { LineChart, Sheet, useObjectUrl } from '../components/ui'
import { NumInput } from '../components/NumInput'

async function shrink(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not read photo'))), 'image/jpeg', 0.82))
}

function Thumb({ p, onClick, selected }: { p: Photo; onClick: () => void; selected?: boolean }) {
  const url = useObjectUrl(p.blob)
  return (
    <button className={`thumb ${selected ? 'sel' : ''}`} onClick={onClick}>
      {url && <img src={url} alt={`Progress photo ${p.date}`} />}
      <span>{fmtDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</span>
    </button>
  )
}

function Big({ p }: { p: Photo }) {
  const url = useObjectUrl(p.blob)
  return (
    <figure className="big-photo">
      {url && <img src={url} alt="" />}
      <figcaption>{fmtDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}{p.note && ` · ${p.note}`}</figcaption>
    </figure>
  )
}

export function Body() {
  const { unit } = useSettings()
  const weights = useLiveQuery(() => db.bodyweight.orderBy('date').toArray(), [])
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), [])
  const [val, setVal] = useState<number | null>(null)
  const [date, setDate] = useState(todayISO())
  const [view, setView] = useState<Photo | null>(null)
  const [compare, setCompare] = useState<number[] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  if (!weights || !photos) return null

  // 7-entry rolling average smooths out daily water-weight swings.
  const avg = weights.map((_, i) => {
    const win = weights.slice(Math.max(0, i - 6), i + 1)
    return { x: new Date(weights[i].date).getTime(), y: win.reduce((a, b) => a + b.value, 0) / win.length }
  })
  const latest = weights[weights.length - 1]
  const monthAgo = weights.filter(w => new Date(w.date) <= new Date(Date.now() - 28 * 86400000)).at(-1)

  const addWeight = async () => {
    if (!val) return
    const existing = await db.bodyweight.where('date').equals(date).first()
    if (existing) await db.bodyweight.update(existing.id!, { value: val })
    else await db.bodyweight.add({ date, value: val })
    setVal(null)
  }

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      for (const f of Array.from(files)) await db.photos.add({ date: todayISO(), blob: await shrink(f) })
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const cmp = compare && compare.length === 2 ? compare.map(id => photos.find(p => p.id === id)!).sort((a, b) => a.date.localeCompare(b.date)) : null

  return (
    <div className="screen">
      <header className="top"><h1>Body</h1></header>

      <section className="card">
        <h2>Weight</h2>
        <div className="row gap">
          <NumInput label="Body weight" decimal value={val} onChange={setVal} placeholder={latest ? fmtNum(latest.value) : unit} />
          <input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} />
          <button className="btn primary" onClick={addWeight} disabled={!val}>Log</button>
        </div>
        {latest && (
          <div className="mini-stats">
            <div><b>{fmtNum(latest.value)}{unit}</b><span>latest</span></div>
            <div><b>{fmtNum(Math.round(avg[avg.length - 1].y * 10) / 10)}{unit}</b><span>7-entry avg</span></div>
            <div>
              <b>{monthAgo ? `${latest.value - monthAgo.value >= 0 ? '+' : ''}${fmtNum(Math.round((latest.value - monthAgo.value) * 10) / 10)}${unit}` : '–'}</b>
              <span>vs 4 weeks ago</span>
            </div>
          </div>
        )}
        <LineChart unit={unit} points={weights.map(w => ({ x: new Date(w.date).getTime(), y: w.value }))} secondary={avg} />
        {weights.length > 0 && (
          <details>
            <summary className="muted small">All entries ({weights.length})</summary>
            <ul className="list">
              {[...weights].reverse().map(w => (
                <li key={w.id} className="row between">
                  <span>{fmtDate(w.date)} · <b>{fmtNum(w.value)}{unit}</b></span>
                  <button className="icon-btn" aria-label="Delete entry" onClick={() => db.bodyweight.delete(w.id!)}>✕</button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card">
        <div className="row between">
          <h2>Progress photos</h2>
          {photos.length >= 2 && (
            <button className={`chip ${compare ? 'on' : ''}`} onClick={() => setCompare(compare ? null : [photos[0].id!, photos[photos.length - 1].id!])}>
              {compare ? 'Done' : 'Compare'}
            </button>
          )}
        </div>
        <p className="muted small">Photos stay on this phone only. Same spot, same lighting each time makes comparisons honest.</p>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => addPhotos(e.target.files)} />
        <button className="btn ghost" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Saving…' : '📷 Add photo'}</button>

        {cmp && (
          <div className="compare">
            <Big p={cmp[0]} />
            <Big p={cmp[1]} />
          </div>
        )}
        {compare && <p className="muted small">Tap two photos to compare them.</p>}
        <div className="thumbs">
          {[...photos].reverse().map(p => (
            <Thumb
              key={p.id}
              p={p}
              selected={compare?.includes(p.id!)}
              onClick={() => (compare ? setCompare(compare.includes(p.id!) ? compare.filter(x => x !== p.id) : [...compare.slice(-1), p.id!]) : setView(p))}
            />
          ))}
        </div>
      </section>

      {view && (
        <Sheet title="Progress photo" onClose={() => setView(null)}>
          <Big p={view} />
          <button className="btn danger-ghost" onClick={async () => { if (confirm('Delete this photo permanently?')) { await db.photos.delete(view.id!); setView(null) } }}>Delete photo</button>
        </Sheet>
      )}
    </div>
  )
}
