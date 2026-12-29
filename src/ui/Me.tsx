import { useState } from 'react'
import { formatKey, WEEKDAY_SHORT } from '../domain/dates'
import type { AppState } from '../state/useApp'
import { BackupCard } from './Backup'
import { History } from './History'
import { PrefsForm } from './PrefsForm'
import { GoalForm } from './Setup'

export function Me({ app, onShowIntro }: { app: AppState; onShowIntro?(): void }) {
  const [editing, setEditing] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const goal = app.pendingGoal ?? app.evaluation.goal
  if (!goal) return null

  if (editing) {
    return (
      <GoalForm
        key={app.goals.length}
        title="Your goal"
        intro="Changes apply from next Monday, so this week and your history stay fair."
        submitLabel="Save from next Monday"
        initialDays={goal.plannedWeekdays}
        initialMinutes={goal.minutesPerWorkout}
        onSubmit={async (d, m) => { await app.changeGoal(d, m); setEditing(false) }}
        onCancel={() => setEditing(false)}
      />
    )
  }

  if (prefsOpen) {
    return (
      <PrefsForm
        title="Workout preferences"
        intro="Equipment, level, joints to go easy on and more. Saving rebuilds your plan, so any edits to your days are replaced."
        submitLabel="Save and update plan"
        initial={app.preferences ?? undefined}
        onSubmit={async (p) => { await app.savePreferences(p); setPrefsOpen(false) }}
        onCancel={() => setPrefsOpen(false)}
      />
    )
  }

  const current = app.evaluation.goal
  return (
    <div className="stack">
      <section className="card">
        <div className="week-head"><h3>Your goal</h3><button className="btn" onClick={() => setEditing(true)}>Change</button></div>
        <p style={{ margin: '4px 0' }}>
          {current?.plannedWeekdays.length} days a week · {current?.minutesPerWorkout} min
        </p>
        <p className="muted" style={{ margin: 0 }}>{current?.plannedWeekdays.map((d) => WEEKDAY_SHORT[d]).join(' · ')}</p>
        {app.pendingGoal && (
          <p className="note">New goal ({app.pendingGoal.plannedWeekdays.length} days × {app.pendingGoal.minutesPerWorkout} min) starts {formatKey(app.pendingGoal.effectiveFrom)}.</p>
        )}
      </section>
      <section className="card">
        <h3>Workout preferences</h3>
        <p className="hint" style={{ marginTop: 6 }}>Equipment, fitness level, joints to take it easy on, favorite exercises.</p>
        <button className="btn" onClick={() => setPrefsOpen(true)}>Edit preferences</button>
      </section>
      <BackupCard app={app} />
      <History app={app} />
      {onShowIntro && <button className="btn" onClick={onShowIntro}>How it works</button>}
    </div>
  )
}
