import { exerciseById } from './exercises'
import { LEVEL_INDEX, SET_CAP } from './generator'
import type { Level, PlanDay, PlannedExercise, Session, SessionDetail } from './types'

export interface ProgressionChange {
  exerciseId: string
  name: string
  from: { sets: number; reps: number }
  to: { sets: number; reps: number }
}

export interface Suggestion {
  planDayId: string
  reason: 'tooLight' | 'consistent'
  changes: ProgressionChange[]
}

const sameTargets = (day: PlanDay, d: SessionDetail) => {
  const planned = d.exercises.filter((x) => x.bonusRound === 0)
  return (
    planned.length === day.exercises.length &&
    day.exercises.every((p, i) => planned[i].exerciseId === p.exerciseId && planned[i].sets === p.sets && planned[i].reps === p.reps)
  )
}

const fullyDone = (d: SessionDetail) => d.exercises.filter((x) => x.bonusRound === 0).every((x) => x.status === 'done')

/** Next step for one exercise: more reps, then (at the cap) one more set. */
export function bump(p: PlannedExercise, level: Level): PlannedExercise {
  const ex = exerciseById(p.exerciseId)
  if (!ex) return p
  const step = ex.unit === 'seconds' ? 5 : 2
  if (p.reps < ex.maxReps) return { ...p, reps: Math.min(ex.maxReps, p.reps + step) }
  if (p.sets < SET_CAP[level]) return { ...p, sets: p.sets + 1, reps: ex.baseReps[LEVEL_INDEX[level]] }
  return p
}

/**
 * Suggests harder targets for a day when the latest session at its CURRENT
 * targets finished the plan early (too light), or the last two sessions at
 * those targets were completed in full. Edited targets reset the history.
 */
export function suggestProgression(
  day: PlanDay,
  level: Level,
  sessions: readonly Session[],
  details: readonly SessionDetail[],
): Suggestion | null {
  const sessionById = new Map(sessions.map((s) => [s.id, s]))
  const history = details
    .filter((d) => d.planDayId === day.id && sessionById.get(d.sessionId)?.completed && sameTargets(day, d))
    .sort((a, b) => sessionById.get(b.sessionId)!.startedAt.localeCompare(sessionById.get(a.sessionId)!.startedAt))

  const latest = history[0]
  if (!latest) return null
  const reason = latest.tooLight ? 'tooLight' : history.length >= 2 && fullyDone(history[0]) && fullyDone(history[1]) ? 'consistent' : null
  if (!reason) return null

  const changes: ProgressionChange[] = []
  for (const p of day.exercises) {
    const next = bump(p, level)
    if (next.reps !== p.reps || next.sets !== p.sets) {
      changes.push({ exerciseId: p.exerciseId, name: exerciseById(p.exerciseId)?.name ?? p.exerciseId, from: { sets: p.sets, reps: p.reps }, to: { sets: next.sets, reps: next.reps } })
    }
  }
  return changes.length ? { planDayId: day.id, reason, changes } : null
}

export function applySuggestion(day: PlanDay, s: Suggestion): PlanDay {
  return {
    ...day,
    exercises: day.exercises.map((p) => {
      const c = s.changes.find((x) => x.exerciseId === p.exerciseId)
      return c ? { ...p, sets: c.to.sets, reps: c.to.reps } : p
    }),
  }
}
