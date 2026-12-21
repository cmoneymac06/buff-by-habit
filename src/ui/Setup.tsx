import { useState } from 'react'
import { MAX_WORKOUT_MINUTES, MIN_WORKOUT_MINUTES } from '../domain/config'
import { WEEKDAY_SHORT } from '../domain/dates'
import type { Weekday } from '../domain/types'

interface Props {
  title: string
  intro: string
  submitLabel: string
  initialDays?: Weekday[]
  initialMinutes?: number
  onSubmit(days: Weekday[], minutes: number): void | Promise<void>
  onCancel?(): void
}

export function GoalForm({ title, intro, submitLabel, initialDays = [0, 1, 2, 3, 4], initialMinutes = 20, onSubmit, onCancel }: Props) {
  const [days, setDays] = useState<Weekday[]>(initialDays)
  const [minutes, setMinutes] = useState(initialMinutes)
  const toggle = (d: Weekday) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))
  const valid = days.length >= 1 && minutes >= MIN_WORKOUT_MINUTES && minutes <= MAX_WORKOUT_MINUTES

  return (
    <div className="card form">
      <h2>{title}</h2>
      <p className="muted">{intro}</p>

      <label className="label">Workout days</label>
      <div className="day-picker">
        {WEEKDAY_SHORT.map((name, i) => (
          <button
            key={name}
            type="button"
            className={days.includes(i as Weekday) ? 'day on' : 'day'}
            aria-pressed={days.includes(i as Weekday)}
            onClick={() => toggle(i as Weekday)}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="hint">
        {days.length} {days.length === 1 ? 'day' : 'days'} a week. Any {days.length} days in the week count, so you can swap days freely.
      </p>

      <label className="label" htmlFor="minutes">Minutes per workout</label>
      <div className="stepper">
        <button type="button" onClick={() => setMinutes((m) => Math.max(MIN_WORKOUT_MINUTES, m - 5))} aria-label="Less time">−</button>
        <input
          id="minutes"
          type="number"
          inputMode="numeric"
          value={minutes}
          min={MIN_WORKOUT_MINUTES}
          max={MAX_WORKOUT_MINUTES}
          onChange={(e) => setMinutes(Number(e.target.value))}
        />
        <button type="button" onClick={() => setMinutes((m) => Math.min(MAX_WORKOUT_MINUTES, m + 5))} aria-label="More time">+</button>
      </div>
      {minutes < MIN_WORKOUT_MINUTES && <p className="hint bad">Workouts are at least {MIN_WORKOUT_MINUTES} minutes.</p>}

      <div className="row">
        {onCancel && <button className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn primary" disabled={!valid} onClick={() => void onSubmit(days, minutes)}>
          {submitLabel}
        </button>
      </div>
    </div>
  )
}
