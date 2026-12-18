import type { Session, SessionDetail, WeightUnit } from './types'

export interface LoggedWeight { weight: number; unit: WeightUnit }

/** The weight used the last time this exercise was logged with one, newest session first. */
export function lastWeight(exerciseId: string, sessions: readonly Session[], details: readonly SessionDetail[]): LoggedWeight | null {
  const byId = new Map(details.map((d) => [d.sessionId, d]))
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
