import { equipmentLabel, exerciseById, FOCUS_LABEL } from '../domain/exercises'
import type { PlanDay } from '../domain/types'

const target = (p: { sets: number; reps: number }, unit?: 'reps' | 'seconds') => `${p.sets} × ${p.reps}${unit === 'seconds' ? ' sec' : ''}`

/** Shown before the clock starts, so equipment can be set out first. */
export function ReadyScreen({ day, minutes, easy, onStart, onBack }: { day: PlanDay; minutes: number; easy: boolean; onStart(): void; onBack(): void }) {
  const exs = day.exercises.flatMap((p) => {
    const ex = exerciseById(p.exerciseId)
    return ex ? [{ p, ex }] : []
  })
  const gear = [...new Set(exs.flatMap(({ ex }) => ex.equipment))].map(equipmentLabel)

  return (
    <div className="overlay">
      <div className="timer-body top" style={{ alignItems: 'stretch', textAlign: 'left' }}>
        <h2 style={{ margin: '8px 0 4px' }}>{FOCUS_LABEL[day.focus]} day{easy ? ' · easy week' : ''}</h2>
        <p className="muted" style={{ margin: 0 }}>{minutes} minutes. The clock starts when you tap Start.</p>
        <ul className="list" style={{ marginTop: 16 }}>
          {exs.map(({ p, ex }, i) => (
            <li key={i}><span>{ex.name}</span><span className="muted">{target(p, ex.unit)}</span></li>
          ))}
        </ul>
        {gear.length > 0 && <p className="hint">Have ready: {gear.join(', ')}</p>}
        <div className="row" style={{ marginTop: 'auto' }}>
          <button className="btn ghost" onClick={onBack}>Back</button>
          <button className="btn primary big" onClick={onStart}>Start</button>
        </div>
      </div>
    </div>
  )
}
