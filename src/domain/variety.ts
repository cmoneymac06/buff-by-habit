import { weekStartOf } from './dates'
import { allExercises, exerciseById, HARDER_VERSION, isWeighted, readyForHarder } from './exercises'
import { eligibleExercises, LEVEL_INDEX, type PrefsInput } from './generator'
import type { DateKey, PlanDay, PlannedExercise, PlanVersion, Session, SessionDetail } from './types'
import { lastWeight } from './weights'

/**
 * Keeping workouts fresh. Three pieces, all offered and never forced:
 *  - harder versions of an exercise (see progression.ts),
 *  - swap-ins: new exercises in place of old ones every few weeks,
 *  - an easy week: a lighter week every few weeks.
 * Choices live in plan history (`PlanVersion.variety`), so nothing is stored twice.
 */

/** Offer swap-ins after this long without a fresh plan, and only if the user has trained enough. */
export const SWAP_EVERY_DAYS = 28
export const SWAP_MIN_WORKOUTS = 8
export const MAX_SWAPS_PER_DAY = 2
/** Offer an easy week after this many trained weeks (fewer after "not now"). */
export const EASY_AFTER_WEEKS = 5
export const EASY_AFTER_SKIP_WEEKS = 3
/** Easy week: share of the usual reps. */
export const EASY_REP_FACTOR = 0.7

export const easyReps = (reps: number): number => Math.max(1, Math.ceil(reps * EASY_REP_FACTOR))

/** The day with lighter targets for an easy week. */
export const easyDay = (day: PlanDay): PlanDay => ({ ...day, exercises: day.exercises.map((p) => ({ ...p, reps: easyReps(p.reps) })) })

// ---- easy week

export const isEasyWeek = (plans: readonly PlanVersion[], today: DateKey): boolean =>
  plans.some((p) => p.variety?.kind === 'easy_week' && p.variety.weekStart === weekStartOf(today))

/** Whether to offer an easy week now. */
export function easyWeekOffer(plans: readonly PlanVersion[], sessions: readonly Session[], today: DateKey): boolean {
  const thisWeek = weekStartOf(today)
  const events = plans
    .filter((p) => p.variety?.kind === 'easy_week' || p.variety?.kind === 'easy_skipped')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  // Already on one, or already said "not now" this week.
  if (events.some((p) => (p.variety as { weekStart: DateKey }).weekStart === thisWeek)) return false
  const last = events.at(-1)?.variety as { kind: string; weekStart: DateKey } | undefined
  const weeks = new Set(
    sessions
      .filter((s) => s.completed)
      .map((s) => weekStartOf(s.dateKey))
      .filter((w) => w < thisWeek && (!last || w > last.weekStart)),
  )
  return weeks.size >= (last?.kind === 'easy_skipped' ? EASY_AFTER_SKIP_WEEKS : EASY_AFTER_WEEKS)
}

// ---- swap-ins

export interface Swap {
  index: number
  from: PlannedExercise
  to: PlannedExercise
}
export interface SwapOffer {
  days: Array<{ dayId: string; focus: PlanDay['focus']; swaps: Swap[] }>
}

/** When the plan last got a fresh look: generated, or a swap choice. */
function freshSince(plans: readonly PlanVersion[]): string | null {
  return (
    plans
      .filter((p) => p.source === 'generated' || p.variety?.kind === 'swap' || p.variety?.kind === 'swap_skipped')
      .map((p) => p.createdAt)
      .sort()
      .at(-1) ?? null
  )
}

/** Whether enough time and training have passed to look for swaps. */
export function swapDue(plans: readonly PlanVersion[], sessions: readonly Session[], nowMs: number): boolean {
  const since = freshSince(plans)
  if (!since) return false
  if (nowMs - new Date(since).getTime() < SWAP_EVERY_DAYS * 86_400_000) return false
  return sessions.filter((s) => s.completed && s.startedAt > since).length >= SWAP_MIN_WORKOUTS
}

/**
 * Picks up to two exercises per day to replace with a similar one (same muscle
 * group, same or neighbouring difficulty) that the user has done least. Left
 * alone: favorites, the user's own exercises, anything with a logged weight,
 * and exercises ready for their harder version (that step is offered separately).
 */
export function proposeSwaps(
  plan: PlanVersion,
  prefs: PrefsInput,
  sessions: readonly Session[],
  details: readonly SessionDetail[],
  nowMs: number,
): SwapOffer | null {
  const recent = new Set(sessions.filter((s) => s.completed && nowMs - new Date(s.startedAt).getTime() < SWAP_EVERY_DAYS * 86_400_000).map((s) => s.id))
  const used = new Map<string, number>()
  for (const d of details) if (recent.has(d.sessionId)) for (const r of d.exercises) used.set(r.exerciseId, (used.get(r.exerciseId) ?? 0) + 1)
  const inPlan = new Set(plan.days.flatMap((d) => d.exercises.map((p) => p.exerciseId)))
  const pool = eligibleExercises(prefs, allExercises().filter((x) => !x.custom))
  const li = LEVEL_INDEX[prefs.level]

  const days: SwapOffer['days'] = []
  for (const day of plan.days) {
    const taken = new Set(day.exercises.map((p) => p.exerciseId))
    const order = day.exercises
      .map((p, index) => ({ p, index, ex: exerciseById(p.exerciseId) }))
      .filter((x) => x.ex && !x.ex.custom && !(HARDER_VERSION[x.p.exerciseId] && readyForHarder(x.ex, x.p.reps)) && !prefs.favorites.includes(x.p.exerciseId) && !(isWeighted(x.ex) && lastWeight(x.p.exerciseId, sessions, details)))
      .sort((a, b) => (used.get(b.p.exerciseId) ?? 0) - (used.get(a.p.exerciseId) ?? 0) || a.index - b.index)
    const swaps: Swap[] = []
    for (const { p, index, ex } of order) {
      if (swaps.length >= MAX_SWAPS_PER_DAY) break
      const score = (c: { id: string; difficulty: number }) =>
        (inPlan.has(c.id) ? 1000 : 0) + (used.get(c.id) ?? 0) * 10 + Math.abs(c.difficulty - ex!.difficulty) * 5
      const next = pool
        .filter((c) => c.focus === ex!.focus && !taken.has(c.id) && Math.abs(c.difficulty - ex!.difficulty) <= 1 && c.unit === ex!.unit)
        .sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id))[0]
      if (!next) continue
      const reps = Math.min(next.maxReps, Math.max(1, Math.round((p.reps * next.baseReps[li]) / ex!.baseReps[li])))
      taken.add(next.id)
      inPlan.add(next.id)
      swaps.push({ index, from: p, to: { exerciseId: next.id, sets: p.sets, reps } })
    }
    if (swaps.length) days.push({ dayId: day.id, focus: day.focus, swaps })
  }
  return days.length ? { days } : null
}

/** The plan's days with an offer's swaps made. A swap is skipped if the day changed since. */
export function applySwaps(days: readonly PlanDay[], offer: SwapOffer): PlanDay[] {
  return days.map((d) => {
    const o = offer.days.find((x) => x.dayId === d.id)
    if (!o) return d
    const exercises = [...d.exercises]
    for (const s of o.swaps) if (exercises[s.index]?.exerciseId === s.from.exerciseId) exercises[s.index] = s.to
    return { ...d, exercises }
  })
}
