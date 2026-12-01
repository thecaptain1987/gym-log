import { useEffect, useRef, useState } from 'react'
import { setSetting, useSettings } from '../lib/db'
import { SPLITS } from '../lib/splits'
import { importAll, saveBackup } from '../lib/backup'
import { Sheet } from '../components/ui'

export function Settings({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  const fileRef = useRef<HTMLInputElement>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  return (
    <Sheet title="Settings" onClose={onClose}>
      <h3 className="section">Training split</h3>
      <div className="options">
        {SPLITS.map(sp => (
          <button key={sp.id} className={`option ${s.split === sp.id ? 'on' : ''}`} onClick={() => setSetting('split', sp.id)}>
            <b>{sp.name}</b>
            <span className="muted small">{sp.blurb}</span>
          </button>
        ))}
      </div>

      <h3 className="section">Units</h3>
      <div className="chips">
        {(['kg', 'lb'] as const).map(u => (
          <button key={u} className={`chip ${s.unit === u ? 'on' : ''}`} onClick={() => setSetting('unit', u)}>{u}</button>
        ))}
      </div>
      <p className="muted small">Numbers aren't converted. Pick one and stick with it.</p>

      <h3 className="section">Rest timer</h3>
      <label className="field row between">Big lifts (seconds)
        <input type="number" inputMode="numeric" value={s.restCompound} onChange={e => setSetting('restCompound', Number(e.target.value) || 0)} />
      </label>
      <label className="field row between">Smaller lifts (seconds)
        <input type="number" inputMode="numeric" value={s.restIsolation} onChange={e => setSetting('restIsolation', Number(e.target.value) || 0)} />
      </label>

      <h3 className="section">Your data</h3>
      <p className="muted small">
        Everything is stored on this phone only. Back it up now and then (e.g. to OneDrive or Google Drive). You can also use a backup to move to a new phone.
      </p>
      <div className="row gap">
        <button className="btn" onClick={() => saveBackup().catch(e => setMsg((e as Error).message))}>Back up</button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>Restore…</button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async e => {
        const f = e.target.files?.[0]
        if (!f) return
        if (!confirm('Restoring replaces everything currently in the app with the backup. Continue?')) return
        try { await importAll(f); setMsg('Restored ✔') } catch (err) { setMsg((err as Error).message) }
        e.target.value = ''
      }} />
      {persisted === false && (
        <p className="muted small">
          Storage isn't locked in yet. Add the app to your home screen; that stops the phone clearing it.{' '}
          <button className="link" onClick={() => navigator.storage.persist().then(setPersisted)}>Ask now</button>
        </p>
      )}
      {persisted && <p className="muted small">✔ Storage is protected from automatic clean-up.</p>}
      {msg && <p className="note">{msg}</p>}

      <h3 className="section">About</h3>
      <p className="muted small">
        Exercise data and pictures come from the public-domain <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">free-exercise-db</a>.
        Pictures load the first time you view them, then work offline.
      </p>
    </Sheet>
  )
}
