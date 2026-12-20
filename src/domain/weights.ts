import type { Session, SessionDetail, WeightUnit } from './types'

export interface LoggedWeight { weight: number; unit: WeightUnit }

/** The weight used the last time this exercise was logged with one, newest session first. */
export function lastWeight(exerciseId: string, sessions: readonly Session[], details: readonly SessionDetail[]): LoggedWeight | null {
  const byId = new Map(details.filter((d) => !d.easy).map((d) => [d.sessionId, d]))
  const ordered = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  for (const s of ordered) {
    const r = byId.get(s.id)?.exercises.find((e) => e.exerciseId === exerciseId && e.weight !== undefined && e.weight > 0 && (e.setsDone ?? 0) > 0)
    if (r) return { weight: r.weight!, unit: r.weightUnit ?? 'lb' }
  }
  return null
}

/** Step for the +/- buttons. */
export const weightStep = (unit: WeightUnit) => (unit === 'kg' ? 2.5 : 5)

export const formatWeight = (w: number, unit: WeightUnit) => `${Number.isInteger(w) ? w : w.toFixed(1)} ${unit}`

export interface WeightSuggestion {
  exerciseId: string
  from: LoggedWeight
  to: LoggedWeight
  /** `tooLight`: the plan finished early at this weight. `consistent`: two full workouts in a row at it. */
  reason: 'tooLight' | 'consistent'
}

/**
 * Suggests a heavier weight when the latest workout with this exercise was
 * finished in full at that weight and either the whole plan came up too
 * light, or the workout before it was also finished in full at the same
 * weight. Using a different weight starts the count over, and so does a
 * workout where the exercise was not completed.
 */
export function suggestWeight(exerciseId: string, sessions: readonly Session[], details: readonly SessionDetail[]): WeightSuggestion | null {
  const byId = new Map(details.filter((d) => !d.easy).map((d) => [d.sessionId, d]))
  const logged = [...sessions]
    .filter((s) => s.completed)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .flatMap((s) => {
      const d = byId.get(s.id)
      const r = d?.exercises.find((e) => e.exerciseId === exerciseId && e.bonusRound === 0 && e.weight !== undefined && e.weight > 0)
      return d && r ? [{ weight: r.weight!, unit: r.weightUnit ?? ('lb' as WeightUnit), done: r.status === 'done', tooLight: d.tooLight }] : []
    })
  const [latest, before] = logged
  if (!latest || !latest.done) return null
  const same = !!before && before.done && before.weight === latest.weight && before.unit === latest.unit
  const reason = latest.tooLight ? 'tooLight' : same ? 'consistent' : null
  if (!reason) return null
  return {
    exerciseId,
    from: { weight: latest.weight, unit: latest.unit },
    to: { weight: latest.weight + weightStep(latest.unit), unit: latest.unit },
    reason,
  }
}

/** About 60% of the usual weight, rounded to a step, for an easy week. Never below one step. */
export function easyWeight(w: number, unit: WeightUnit): number {
  const step = weightStep(unit)
  return Math.max(step, Math.round((w * 0.6) / step) * step)
}
