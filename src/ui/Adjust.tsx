import { useMemo, useState } from 'react'
import { adjustRows, type Choice } from '../domain/adjust'
import type { PlanDay } from '../domain/types'
import type { AppState } from '../state/useApp'

const LABEL: Record<Choice, string> = { keep: 'Keep', reps: '+ Reps', weight: '+ Weight', harder: 'Harder' }
const CHOICES: Choice[] = ['keep', 'reps', 'weight', 'harder']

/** After a workout: one choice per exercise for next time. Suggestions come pre-selected. */
export function AdjustPanel({ app, dayId }: { app: AppState; dayId: string }) {
  const day = app.plan?.days.find((d) => d.id === dayId)
  const rows = useMemo(() => (day ? adjustRows(day, app.suggestions[dayId], app.adjustContext) : []), [day, app.suggestions, dayId, app.adjustContext])
  const [choices, setChoices] = useState<Record<string, Choice>>(() => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggested])))
  const [open, setOpen] = useState(() => rows.some((r) => r.ready))
  const [saved, setSaved] = useState<PlanDay[] | null>(null)
  const [done, setDone] = useState(false)
  if (!day || rows.length === 0) return null

  if (done) {
    return (
      <div className="card" style={{ width: '100%' }}>
        <b>Saved for next time.</b>
        {saved && <button className="btn ghost" onClick={() => { void app.savePlanDays(saved).then(() => { setSaved(null); setDone(false); setOpen(true) }) }}>Undo</button>}
      </div>
    )
  }
  if (!open) return <button className="btn" style={{ width: '100%' }} onClick={() => setOpen(true)}>Adjust exercises</button>

  const changed = rows.filter((r) => (choices[r.exerciseId] ?? 'keep') !== 'keep').length
  return (
    <div className="adjust" style={{ width: '100%' }}>
      <h3>Adjust for next time</h3>
      {rows.map((r) => {
        const picked = choices[r.exerciseId] ?? 'keep'
        return (
          <div key={r.exerciseId} className={r.ready ? 'ex-row ready' : 'ex-row'}>
            <div className="ex-top"><span>{r.name}{r.ready && <small className="ready-tag">Ready</small>}</span><small className="muted">{r.now}</small></div>
            <div className="seg">
              {CHOICES.map((c) => (
                <button key={c} type="button" className={picked === c ? 'on' : ''} disabled={!r.can[c]} aria-pressed={picked === c} onClick={() => setChoices((cur) => ({ ...cur, [r.exerciseId]: c }))}>{LABEL[c]}</button>
              ))}
            </div>
            {picked !== 'keep' && <small className="muted">Next time: {r.next[picked]}</small>}
          </div>
        )
      })}
      <button className="btn primary big" onClick={() => { setSaved(app.plan?.days ?? null); void app.adjustDay(dayId, choices).then(() => setDone(true)) }}>
        {changed ? `Apply ${changed} ${changed === 1 ? 'change' : 'changes'}` : 'Keep everything'}
      </button>
    </div>
  )
}

/** Workouts tab: tap an exercise, then nudge its reps or weight right away. */
export function QuickAdjust({ app, day, exerciseId }: { app: AppState; day: PlanDay; exerciseId: string }) {
  const row = adjustRows(day, undefined, app.adjustContext).find((r) => r.exerciseId === exerciseId)
  const planned = day.exercises.find((p) => p.exerciseId === exerciseId)
  const [text, setText] = useState('')
  if (!row || !planned) return null
  const unit = app.adjustContext.weightUnit
  const go = (a: 'lessReps' | 'reps' | 'weight') => void app.adjustExercise(day.id, exerciseId, a)
  const n = parseFloat(text)
  return (
    <div className="quick-wrap">
      <div className="seg quick">
        <button type="button" onClick={() => go('lessReps')}>− Reps</button>
        <button type="button" disabled={!row.can.reps} onClick={() => go('reps')}>+ Reps</button>
        {row.weighted && <button type="button" disabled={!row.can.weight} onClick={() => go('weight')}>+ Weight</button>}
      </div>
      {row.weighted && (
        <div className="weight-set">
          <input aria-label={`Starting weight in ${unit}`} inputMode="decimal" placeholder={`Weight (${unit})`} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="btn" disabled={!(n > 0)} onClick={() => { void app.setExerciseWeight(day.id, exerciseId, n); setText('') }}>Set weight</button>
        </div>
      )}
      {row.weighted && !row.can.weight && <small className="muted">No weight yet. Type what you use, or enter it during your next workout.</small>}
    </div>
  )
}
