import type { PlanDay, PlanVersion, Session, SessionDetail } from './types'

/** Latest record wins (by creation time). */
export function latestPlan(plans: readonly PlanVersion[]): PlanVersion | null {
  return [...plans].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1) ?? null
}

/**
 * The rotation is a queue: the next day follows the last COMPLETED guided
 * workout, whatever weekday it happened on. Swapping days never skips a focus.
 */
export function nextPlanDay(plan: PlanVersion | null, sessions: readonly Session[], details: readonly SessionDetail[]): PlanDay | null {
  if (!plan || plan.days.length === 0) return null
  const detailBySession = new Map(details.map((d) => [d.sessionId, d]))
  const last = [...sessions]
    .filter((s) => s.completed && detailBySession.get(s.id)?.planDayId)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .at(-1)
  if (!last) return plan.days[0]
  const idx = plan.days.findIndex((d) => d.id === detailBySession.get(last.id)!.planDayId)
  return idx === -1 ? plan.days[0] : plan.days[(idx + 1) % plan.days.length]
}
