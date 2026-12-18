import { useState } from 'react'
import { exerciseById, FOCUS_LABEL, type Exercise } from '../domain/exercises'
import { eligibleExercises, estimateDaySeconds, LEVEL_INDEX } from '../domain/generator'
import type { DayFocus, PlanDay, PlannedExercise, WorkoutStyle } from '../domain/types'
import type { AppState } from '../state/useApp'
import { coverageCheck, focusSources, frequencyLine } from '../domain/splits'
import { SplitPicker } from './SplitPicker'
import { PrefsForm } from './PrefsForm'

export const target = (p: { sets: number; reps: number }, ex?: Exercise) =>
  `${p.sets} × ${p.reps}${ex?.unit === 'seconds' ? ' sec' : ''}`

const FOCUS_CHOICES: DayFocus[] = ['push', 'pull', 'legs', 'core', 'upper', 'lower', 'mixed', 'full']

function DayEditor({ day, app, onSave, onCancel, onMove, onRemove }: {
  day: PlanDay; app: AppState; onSave(d: PlanDay): void; onCancel(): void
  onMove?(dir: -1 | 1): void; onRemove?(): void
}) {
  const [items, setItems] = useState<PlannedExercise[]>(day.exercises)
  const [focus, setFocus] = useState<DayFocus>(day.focus)
  const [style, setStyle] = useState<WorkoutStyle>(day.style ?? 'straight')
  const level = app.preferences?.level ?? 'intermediate'
  const pool = app.preferences
    ? eligibleExercises(app.preferences)
    : eligibleExercises({ equipment: [], level, limitations: [], favorites: [], avoid: [] })
  const canonical = (focus: PlanDay['focus']) => {
    const src = focusSources(focus)
    return src ? pool.filter((x) => src.includes(x.focus)) : pool
  }
  const options = (current?: string) => {
    const list = canonical(focus)
    return current && !list.some((x) => x.id === current) ? [exerciseById(current)!, ...list] : list
  }
  const patch = (i: number, p: Partial<PlannedExercise>) => setItems(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)))
  const swap = (i: number, id: string) => {
    const ex = exerciseById(id)!
    patch(i, { exerciseId: id, reps: ex.baseReps[LEVEL_INDEX[level]] })
  }
  const unused = options().filter((x) => !items.some((i) => i.exerciseId === x.id))

  return (
    <div className="editor">
      <label className="field-row">
        <span className="label">Focus</span>
        <select aria-label="Day focus" value={focus} onChange={(e) => {
          const f = e.target.value as DayFocus
          const fresh = app.buildDay(f)
          setFocus(fresh?.focus ?? f)
          if (fresh) setItems(fresh.exercises)
        }}>
          {FOCUS_CHOICES.map((f) => <option key={f} value={f}>{FOCUS_LABEL[f]}</option>)}
        </select>
      </label>
      <p className="hint" style={{ margin: 0 }}>Changing the focus swaps in a fresh set of exercises for it.</p>
      <div className="seg-toggle" role="group" aria-label="Workout style">
        <button className={style === 'circuit' ? 'on' : ''} onClick={() => setStyle('circuit')}>Circuit</button>
        <button className={style === 'straight' ? 'on' : ''} onClick={() => setStyle('straight')}>Straight sets</button>
      </div>
      <p className="hint" style={{ margin: 0 }}>{style === 'circuit' ? 'One set of each exercise per round, then repeat.' : 'All sets of one exercise, then the next.'}</p>
      {items.map((p, i) => {
        const ex = exerciseById(p.exerciseId)
        return (
          <div className="ed-row" key={`${p.exerciseId}-${i}`}>
            <select aria-label="Exercise" value={p.exerciseId} onChange={(e) => swap(i, e.target.value)}>
              {options(p.exerciseId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <div className="mini-step">
              <button aria-label="Fewer sets" onClick={() => patch(i, { sets: Math.max(1, p.sets - 1) })}>−</button>
              <span>{p.sets} sets</span>
              <button aria-label="More sets" onClick={() => patch(i, { sets: Math.min(8, p.sets + 1) })}>+</button>
            </div>
            <div className="mini-step">
              <button aria-label="Fewer reps" onClick={() => patch(i, { reps: Math.max(1, p.reps - (ex?.unit === 'seconds' ? 5 : 1)) })}>−</button>
              <span>{p.reps}{ex?.unit === 'seconds' ? ' sec' : ' reps'}</span>
              <button aria-label="More reps" onClick={() => patch(i, { reps: Math.min(200, p.reps + (ex?.unit === 'seconds' ? 5 : 1)) })}>+</button>
            </div>
            <button className="icon-btn" aria-label="Remove exercise" disabled={items.length <= 1} onClick={() => setItems(items.filter((_, idx) => idx !== i))}>✕</button>
          </div>
        )
      })}
      {unused.length > 0 && (
        <select aria-label="Add exercise" value="" onChange={(e) => {
          const ex = exerciseById(e.target.value)
          if (ex) setItems([...items, { exerciseId: ex.id, sets: 2, reps: ex.baseReps[LEVEL_INDEX[level]] }])
        }}>
          <option value="">+ Add exercise…</option>
          {unused.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <p className="hint">About {Math.round(estimateDaySeconds(items, style) / 60)} min of work (goal {app.plan?.basis.minutes} min, leaving room for rest).</p>
      <div className="row">
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" onClick={() => onSave({ ...day, focus, style, exercises: items })}>Save day</button>
      </div>
      {(onMove || onRemove) && (
        <div className="row">
          {onMove && <button className="btn ghost" onClick={() => onMove(-1)}>Move earlier</button>}
          {onMove && <button className="btn ghost" onClick={() => onMove(1)}>Move later</button>}
          {onRemove && <button className="btn ghost" onClick={onRemove}>Remove day</button>}
        </div>
      )}
    </div>
  )
}

export function PlanScreen({ app, onTimerOnly, onStartDay }: { app: AppState; onTimerOnly(): void; onStartDay(dayId: string): void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [confirmRegen, setConfirmRegen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const { plan, preferences: prefs } = app

  if (!plan || prefsOpen) {
    return (
      <PrefsForm
        key={prefsOpen ? 'edit' : 'new'}
        title={plan ? 'Plan preferences' : 'Build your workout plan'}
        intro="Tell me what you have and what you're comfortable with. I'll build a rotation of workouts sized to your goal."
        submitLabel={plan ? 'Rebuild my plan' : 'Build my plan'}
        initial={prefs ?? undefined}
        onSubmit={async (p) => { await app.savePreferences(p); setPrefsOpen(false) }}
        onCancel={plan ? () => setPrefsOpen(false) : undefined}
      />
    )
  }

  if (pickerOpen) return <SplitPicker app={app} onClose={() => setPickerOpen(false)} />

  const notes = coverageCheck(plan.days)
  const days = plan.days
  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= days.length) return
    const next = [...days]
    ;[next[i], next[j]] = [next[j], next[i]]
    await app.savePlanDays(next)
  }

  return (
    <div className="stack">
      {app.planStale && (
        <div className="card note">
          Your goal changed to match {app.goals.at(-1)?.minutesPerWorkout} min. Rebuild the plan to fit it?
          <div className="row"><button className="btn primary" onClick={() => void app.regeneratePlan()}>Rebuild plan</button></div>
        </div>
      )}
      <button className="btn" onClick={onTimerOnly} disabled={!!app.timer}>Just run the timer (no exercises)</button>
      <div className="card">
        <div className="week-head">
          <h3>{plan.splitName ? `${plan.splitName}${plan.source === 'edited' ? ' (edited)' : ''}` : 'Your rotation'}</h3>
          <button className="link" onClick={() => setPickerOpen(true)}>Change split ›</button>
        </div>
        <p className="hint" style={{ marginTop: 6 }}>{frequencyLine(plan.days.map((d) => d.focus), plan.basis.daysPerWeek)} per week</p>
        <p className="hint" style={{ marginTop: 6 }}>
          Workouts follow in order, whichever day you train. Want a different one today? Tap Start this one; the rotation carries on from it.
        </p>
      </div>
      {notes.length > 0 && (
        <div className="card note">
          {notes.map((n) => <p key={n.text} style={{ margin: '0 0 6px' }}>{n.text}</p>)}
        </div>
      )}
      {plan.days.map((d, i) => {
        const isNext = app.nextDay?.id === d.id
        const sg = app.suggestions[d.id]
        return (
          <section key={d.id} className={isNext ? 'card next' : 'card'}>
            <div className="week-head">
              <h3>{i + 1}. {FOCUS_LABEL[d.focus]}</h3>
              {isNext ? <span className="badge">Next up</span> : <span className="muted">~{Math.round(estimateDaySeconds(d.exercises, d.style) / 60)} min</span>}
            </div>
            {editing !== d.id && (
              <p className="hint" style={{ margin: '0 0 6px' }}>
                {d.style === 'circuit' ? `Circuit · ${Math.max(...d.exercises.map((e) => e.sets))} rounds, one set of each` : 'Straight sets · all sets of one exercise, then the next'}
              </p>
            )}
            {editing === d.id ? (
              <DayEditor day={d} app={app} onCancel={() => setEditing(null)} onMove={days.length > 1 ? (dir) => void move(i, dir) : undefined} onRemove={days.length > 1 ? async () => { await app.savePlanDays(days.filter((x) => x.id !== d.id)); setEditing(null) } : undefined} onSave={async (nd) => { await app.savePlanDays(plan.days.map((x) => (x.id === d.id ? nd : x))); setEditing(null) }} />
            ) : (
              <>
                <ul className="list">
                  {d.exercises.map((p, j) => (
                    <li key={j}><span>{exerciseById(p.exerciseId)?.name}</span><span className="muted">{target(p, exerciseById(p.exerciseId))}</span></li>
                  ))}
                </ul>
                {sg && (
                  <div className="suggest">
                    <b>{sg.reason === 'tooLight' ? 'That felt light.' : 'You\'re crushing this.'} Level up?</b>
                    <ul>{sg.changes.map((c) => <li key={c.exerciseId}>{c.name}: {c.from.sets}×{c.from.reps} → {c.to.sets}×{c.to.reps}</li>)}</ul>
                    <button className="btn primary" onClick={() => void app.acceptSuggestion(sg)}>Make it harder</button>
                  </div>
                )}
                <div className="row">
                  {!isNext && <button className="btn primary" onClick={() => onStartDay(d.id)} disabled={!!app.timer}>Start this one</button>}
                  <button className="btn" onClick={() => setEditing(d.id)}>Edit</button>
                </div>
              </>
            )}
          </section>
        )
      })}
      <select aria-label="Add a day" value="" onChange={async (e) => {
        const fresh = e.target.value ? app.buildDay(e.target.value as DayFocus) : null
        if (fresh) await app.savePlanDays([...days, fresh])
      }}>
        <option value="">+ Add a day…</option>
        {FOCUS_CHOICES.map((f) => <option key={f} value={f}>{FOCUS_LABEL[f]}</option>)}
      </select>
      <div className="card">
        <div className="row" style={{ marginTop: 0 }}>
          <button className="btn" onClick={() => setPrefsOpen(true)}>Preferences</button>
          <button className="btn" onClick={() => setConfirmRegen(true)}>Rebuild</button>
        </div>
        {confirmRegen && (
          <div className="confirm">
            <p>Rebuilding replaces your days (and any edits) and restarts the rotation.</p>
            <div className="row">
              <button className="btn ghost" onClick={() => setConfirmRegen(false)}>Cancel</button>
              <button className="btn danger" onClick={async () => { await app.regeneratePlan(); setConfirmRegen(false) }}>Rebuild</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
