import { db, type Photo } from './db'

const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = rej
    r.readAsDataURL(b)
  })

export async function exportAll(): Promise<File> {
  const photos = await db.photos.toArray()
  const data = {
    app: 'gym-log',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    ratings: await db.ratings.toArray(),
    bodyweight: await db.bodyweight.toArray(),
    custom: await db.custom.toArray(),
    settings: await db.settings.toArray(),
    photos: await Promise.all(photos.map(async p => ({ ...p, blob: await toDataUrl(p.blob) }))),
  }
  const name = `gym-log-backup-${new Date().toISOString().slice(0, 10)}.json`
  return new File([JSON.stringify(data)], name, { type: 'application/json' })
}

/** Share sheet on phones (save to Files / Drive / OneDrive), plain download elsewhere. */
export async function saveBackup() {
  const file = await exportAll()
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Gym Log backup' })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export async function importAll(file: File) {
  const data = JSON.parse(await file.text())
  if (data.app !== 'gym-log') throw new Error("That file isn't a Gym Log backup.")
  const photos: Photo[] = await Promise.all(
    (data.photos ?? []).map(async (p: Photo & { blob: string }) => ({ ...p, blob: await (await fetch(p.blob)).blob() })),
  )
  await db.transaction('rw', [db.sessions, db.ratings, db.bodyweight, db.custom, db.settings, db.photos], async () => {
    await Promise.all([db.sessions.clear(), db.ratings.clear(), db.bodyweight.clear(), db.custom.clear(), db.settings.clear(), db.photos.clear()])
    await db.sessions.bulkAdd(data.sessions ?? [])
    await db.ratings.bulkAdd(data.ratings ?? [])
    await db.bodyweight.bulkAdd(data.bodyweight ?? [])
    await db.custom.bulkAdd(data.custom ?? [])
    await db.settings.bulkAdd(data.settings ?? [])
    await db.photos.bulkAdd(photos)
  })
}
