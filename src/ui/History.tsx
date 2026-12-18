import { formatKey } from '../domain/dates'
import type { AppState } from '../state/useApp'

export function History({ app }: { app: AppState }) {
  const rows = [...app.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const weeks = [...app.evaluation.weeks].reverse()
  return (
    <div className="stack">
      <section className="card">
        <h3>Weeks</h3>
        {weeks.length === 0 && <p className="muted">No weeks yet.</p>}
        <ul className="list">
          {weeks.map((w) => (
            <li key={w.weekStart}>
              <span>Week of {formatKey(w.weekStart)}</span>
              <span className={w.finished ? (w.misses === 0 ? 'ok' : 'bad') : 'muted'}>
                {w.daysDone.length}/{w.quota}
                {w.finished ? (w.misses === 0 ? ' ✓' : ` · ${w.misses} missed`) : ' · in progress'}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h3>Workouts</h3>
        {rows.length === 0 && <p className="muted">Your first workout will show up here.</p>}
        <ul className="list">
          {rows.map((s) => (
            <li key={s.id}>
              <span>{formatKey(s.dateKey)} · {Math.round(s.elapsedSeconds / 60)} min</span>
              <span className={s.completed ? 'ok' : 'muted'}>
                {s.completed ? `+${app.evaluation.xpBySessionId[s.id] ?? 0} XP` : 'ended early'}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
