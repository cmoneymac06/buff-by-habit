import { exerciseById, HARDER_VERSION, readyForHarder } from './exercises'
import { eligibleExercises, LEVEL_INDEX, SET_CAP, type PrefsInput } from './generator'
import type { Level, PlanDay, PlannedExercise, Session, SessionDetail } from './types'

export interface ProgressionChange {
  exerciseId: string
  name: string
  from: { sets: number; reps: number }
  to: { sets: number; reps: number }
  /** Move to a harder version of the exercise instead of adding reps. */
  swapTo?: { id: string; name: string }
}

/** One line for the screen, e.g. "Pushups: 3×10 → 3×12" or "Incline pushups → Pushups". */
export function describeChange(c: ProgressionChange): string {
  return c.swapTo ? `${c.name} → ${c.swapTo.name}` : `${c.name}: ${c.from.sets}×${c.from.reps} → ${c.to.sets}×${c.to.reps}`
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
  prefs?: PrefsInput,
): Suggestion | null {
  const sessionById = new Map(sessions.map((s) => [s.id, s]))
  const history = details
    .filter((d) => !d.easy && d.planDayId === day.id && sessionById.get(d.sessionId)?.completed && sameTargets(day, d))
    .sort((a, b) => sessionById.get(b.sessionId)!.startedAt.localeCompare(sessionById.get(a.sessionId)!.startedAt))

  const latest = history[0]
  if (!latest) return null
  const reason = latest.tooLight ? 'tooLight' : history.length >= 2 && fullyDone(history[0]) && fullyDone(history[1]) ? 'consistent' : null
  if (!reason) return null

  const changes: ProgressionChange[] = []
  for (const p of day.exercises) {
    const harder = findHarder(day, p, prefs)
    if (harder) {
      changes.push(harder)
      continue
    }
    const next = bump(p, level)
    if (next.reps !== p.reps || next.sets !== p.sets) {
      changes.push({ exerciseId: p.exerciseId, name: exerciseById(p.exerciseId)?.name ?? p.exerciseId, from: { sets: p.sets, reps: p.reps }, to: { sets: next.sets, reps: next.reps } })
    }
  }
  return changes.length ? { planDayId: day.id, reason, changes } : null
}

/**
 * The harder version of an exercise, once the user does what an advanced trainee
 * starts at. A step up may be one level above the user's own, since the move is the point.
 */
export function findHarder(day: PlanDay, p: PlannedExercise, prefs: PrefsInput | undefined): ProgressionChange | undefined {
  const ex = exerciseById(p.exerciseId)
  const harderId = ex && prefs && readyForHarder(ex, p.reps) ? HARDER_VERSION[p.exerciseId] : undefined
  if (!ex || !prefs || !harderId) return undefined
  const stretch = eligibleExercises({ ...prefs, level: prefs.level === 'beginner' ? 'intermediate' : 'advanced' })
  const harder = stretch.find((x) => x.id === harderId && !day.exercises.some((q) => q.exerciseId === x.id))
  if (!harder) return undefined
  return {
    exerciseId: p.exerciseId, name: ex.name, from: { sets: p.sets, reps: p.reps },
    to: { sets: p.sets, reps: harder.baseReps[LEVEL_INDEX[prefs.level]] }, swapTo: { id: harder.id, name: harder.name },
  }
}

export function applySuggestion(day: PlanDay, s: Suggestion): PlanDay {
  return {
    ...day,
    exercises: day.exercises.map((p) => {
      const c = s.changes.find((x) => x.exerciseId === p.exerciseId)
      return c ? { ...p, exerciseId: c.swapTo?.id ?? p.exerciseId, sets: c.to.sets, reps: c.to.reps } : p
    }),
  }
}
