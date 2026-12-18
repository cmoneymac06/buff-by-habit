import { useRef, useState } from 'react'
import { backupFileName, parseBackup, type BackupFile } from '../domain/backup'
import type { AppState } from '../state/useApp'

/** Reads a backup file the user picked and asks before replacing local data. */
export function RestoreButton({ app, label = 'Restore from a backup' }: { app: AppState; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    setError(null)
    if (!file) return
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.')
    }
    if (input.current) input.current.value = ''
  }

  return (
    <div>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      <button className="link" onClick={() => input.current?.click()}>{label}</button>
      {error && <p className="note bad">{error}</p>}
      {pending && (
        <div className="card confirm">
          <p>
            Replace what's on this device with the backup from {new Date(pending.exportedAt).toLocaleDateString()}?
            It has {pending.sessions.filter((s) => s.completed).length} workouts.
          </p>
          <div className="row">
            <button className="btn ghost" onClick={() => setPending(null)}>Cancel</button>
            <button className="btn primary" onClick={async () => { await app.importBackup(pending); setPending(null) }}>Restore</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function BackupCard({ app }: { app: AppState }) {
  const download = () => {
    const b = app.exportBackup()
    if (!b) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = backupFileName()
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <section className="card">
      <h3>Backup</h3>
      <p className="hint" style={{ marginTop: 6 }}>
        Your streaks live on this device only. Save a backup file now and then so you never lose them, or to move to a new phone.
      </p>
      <div className="row"><button className="btn" onClick={download}>Download backup</button></div>
      <div className="center" style={{ marginTop: 10 }}><RestoreButton app={app} /></div>
    </section>
  )
}
