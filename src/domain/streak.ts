import {
  BASE_XP,
  DEFAULT_TIERS,
  EXTRA_DAY_MULTIPLIER,
  MAX_SHIELDS,
  MULTIPLIER_DROP_STEPS,
  MULTIPLIER_MAX,
  MULTIPLIER_STEP,
  START_SHIELDS,
  type TierConfig,
  type TierId,
} from './config'
import { addDays, diffDays, weekdayOf, weekStartOf } from './dates'
import type { DateKey, GoalVersion, Session, Weekday } from './types'

/**
 * Pure streak engine. Input: goal history, sessions, and today's DateKey.
 * Output: everything the UI (or a future server) needs. No I/O, no clock,
 * no timezone math: it relies on the DateKeys stored with each record.
 *
 * Rules
 *  - Calendar weeks (Mon-Sun). Weekly quota = number of planned weekdays.
 *  - Days are flexible: any `quota` distinct days in the week satisfy it.
 *  - A MISS = quota minus distinct workout days, for a finished week.
 *  - A clean week: the streak grows, the XP multiplier steps up (to the cap),
 *    and one shield is earned back (to the max).
 *  - A week with misses uses one shield if there is one: the streak and the
 *    multiplier hold. With no shield, the streak restarts and the multiplier
 *    steps down. Rank (XP) is never lost.
 *  - Achievements (Week, Month, Quarter, Year) are earned each time the streak
 *    reaches a multiple of their length. They are never lost.
 *  - A week whose quota is already met counts immediately, so achievements
 *    fire the moment the last workout is done.
 *  - A goal change only affects weeks from its effective date. Starting
 *    mid-week, only the planned days from the start day on count (at least 1).
 */

export interface TierState {
  id: TierId
  label: string
  spanWeeks: number
  /** Clean weeks in a row (the streak). The same for every tier. */
  streakWeeks: number
  longestStreakWeeks: number
  /** Times this achievement has been earned (permanent). */
  completions: number
  /** 0..1 progress toward the next one. */
  progress: number
}

/** A tier completed (a checkmark earned). `id` is stable, e.g. `month:2`. */
export interface Milestone {
  id: string
  tier: TierId
  /** How many times this tier has now been completed. */
  count: number
  /** The week that completed it. */
  weekStart: DateKey
  xp: number
}

export interface WeekSummary {
  weekStart: DateKey
  quota: number
  /** Distinct days with a completed session. */
  daysDone: DateKey[]
  misses: number
  finished: boolean
  plannedWeekdays: Weekday[]
}

export interface Evaluation {
  hasGoal: boolean
  goal: GoalVersion | null
  weeks: WeekSummary[]
  currentWeek: (WeekSummary & {
    remainingDays: number
    /** Misses that can no longer be avoided this week. */
    lockedMisses: number
    /** Workout days still needed to hit the quota. */
    stillNeeded: number
    /** What this week costs if nothing changes: nothing, a shield, or a multiplier drop. */
    cost: 'none' | 'shield' | 'drop'
  }) | null
  tiers: TierState[]
  /** Workout days in the current week-tier run (0 if broken this week). */
  streakDays: number
  /** Includes milestone XP. */
  xp: number
  /** Every tier completion so far, oldest first. */
  milestones: Milestone[]
  /** Multiplier for a workout done today. */
  xpMultiplier: number
  /** The multiplier after this week, given what it costs so far. */
  multiplierAfter: number
  /** Shields left after this week's cost so far. */
  shields: number
  maxShields: number
  /** Clean weeks in a row. */
  streakWeeks: number
  multiplierMax: number
  /** XP earned by each session (first completed session of a day only). */
  xpBySessionId: Record<string, number>
}

interface Run {
  streakWeeks: number
  longestStreakWeeks: number
  /** Multiplier steps above x1.0. */
  steps: number
  shields: number
  completions: Record<TierId, number>
}

const MAX_STEPS = Math.round((MULTIPLIER_MAX - 1) / MULTIPLIER_STEP)

const freshRun = (tiers: readonly TierConfig[]): Run => ({
  streakWeeks: 0,
  longestStreakWeeks: 0,
  steps: 0,
  shields: START_SHIELDS,
  completions: Object.fromEntries(tiers.map((t) => [t.id, 0])) as Record<TierId, number>,
})

export const multiplierOf = (steps: number): number => Math.round((1 + steps * MULTIPLIER_STEP) * 100) / 100

/** Applies one week's misses. Returns the new run and the achievements it earned. */
function applyWeek(tiers: readonly TierConfig[], r: Run, misses: number): { run: Run; earned: TierId[] } {
  if (misses === 0) {
    const streakWeeks = r.streakWeeks + 1
    const earned = tiers.filter((t) => streakWeeks % t.spanWeeks === 0).map((t) => t.id)
    const completions = { ...r.completions }
    for (const id of earned) completions[id]++
    return {
      run: {
        streakWeeks,
        longestStreakWeeks: Math.max(r.longestStreakWeeks, streakWeeks),
        steps: Math.min(MAX_STEPS, r.steps + 1),
        shields: Math.min(MAX_SHIELDS, r.shields + 1),
        completions,
      },
      earned,
    }
  }
  if (r.shields > 0) return { run: { ...r, shields: r.shields - 1 }, earned: [] }
  return { run: { ...r, streakWeeks: 0, steps: Math.max(0, r.steps - MULTIPLIER_DROP_STEPS) }, earned: [] }
}

/** The goal in effect on `day`, or null before the first goal. */
export function goalOn(goals: readonly GoalVersion[], day: DateKey): GoalVersion | null {
  let current: GoalVersion | null = null
  for (const g of sortGoals(goals)) if (g.effectiveFrom <= day) current = g
  return current
}

function sortGoals(goals: readonly GoalVersion[]): GoalVersion[] {
  return [...goals].sort(
    (a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.createdAt.localeCompare(b.createdAt),
  )
}

export function evaluate(input: {
  goals: readonly GoalVersion[]
  sessions: readonly Session[]
  today: DateKey
  tiers?: readonly TierConfig[]
}): Evaluation {
  const tiers = input.tiers ?? DEFAULT_TIERS
  const goals = sortGoals(input.goals)
  const first = goals[0]

  const view = (r: Run): TierState[] =>
    tiers.map((t) => ({
      id: t.id,
      label: t.label,
      spanWeeks: t.spanWeeks,
      streakWeeks: r.streakWeeks,
      longestStreakWeeks: r.longestStreakWeeks,
      completions: r.completions[t.id],
      progress: t.spanWeeks === 1 ? (r.streakWeeks > 0 ? 1 : 0) : (r.streakWeeks % t.spanWeeks) / t.spanWeeks,
    }))

  const summaryOf = (r: Run, after: Run = r) => ({
    xpMultiplier: multiplierOf(r.steps),
    multiplierAfter: multiplierOf(after.steps),
    shields: after.shields,
    maxShields: MAX_SHIELDS,
    streakWeeks: after.streakWeeks,
    multiplierMax: MULTIPLIER_MAX,
  })

  if (!first || input.today < first.effectiveFrom) {
    return {
      hasGoal: !!first,
      goal: goalOn(goals, input.today),
      weeks: [],
      currentWeek: null,
      tiers: view(freshRun(tiers)),
      streakDays: 0,
      xp: 0,
      milestones: [],
      xpBySessionId: {},
      ...summaryOf(freshRun(tiers)),
    }
  }

  // First completed session per day (sorted), used for day counting and XP.
  const firstByDay = new Map<DateKey, Session>()
  for (const s of [...input.sessions]
    .filter((s) => s.completed)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (!firstByDay.has(s.dateKey)) firstByDay.set(s.dateKey, s)
  }

  let run = freshRun(tiers)
  const weeks: WeekSummary[] = []
  const xpBySessionId: Record<string, number> = {}
  let xp = 0
  const milestones: Milestone[] = []
  let runDays = 0

  const todayWeekStart = weekStartOf(input.today)
  for (let ws = weekStartOf(first.effectiveFrom); ws <= todayWeekStart; ws = addDays(ws, 7)) {
    const we = addDays(ws, 6)
    const finished = we < input.today
    const goal = goalOn(goals, ws) ?? first
    const countFrom = ws < first.effectiveFrom ? first.effectiveFrom : ws
    // A partial first week: planned days before the start day are not owed.
    const plannedFromStart = goal.plannedWeekdays.filter((d) => d >= weekdayOf(countFrom)).length
    const quota =
      ws < first.effectiveFrom
        ? Math.max(1, Math.min(plannedFromStart, diffDays(countFrom, we) + 1))
        : Math.min(goal.plannedWeekdays.length, diffDays(countFrom, we) + 1)

    const daysDone: DateKey[] = []
    for (let d = countFrom; d <= we && d <= input.today; d = addDays(d, 1)) {
      if (firstByDay.has(d)) daysDone.push(d)
    }

    // XP for this week uses the multiplier from weeks BEFORE it.
    const mult = multiplierOf(run.steps)
    daysDone.forEach((d, i) => {
      const s = firstByDay.get(d)!
      const dayXp = Math.round(BASE_XP * mult * (i >= quota ? EXTRA_DAY_MULTIPLIER : 1))
      xpBySessionId[s.id] = dayXp
      xp += dayXp
    })

    const misses = Math.max(0, quota - daysDone.length)
    const summary: WeekSummary = { weekStart: ws, quota, daysDone, misses, finished, plannedWeekdays: goal.plannedWeekdays }
    weeks.push(summary)

    const collect = (earned: TierId[], after: Run) => {
      for (const id of earned) {
        const t = tiers.find((x) => x.id === id)!
        const count = after.completions[id]
        milestones.push({ id: `${id}:${count}`, tier: id, count, weekStart: ws, xp: t.milestoneXp })
        xp += t.milestoneXp
      }
    }

    if (finished) {
      const r = applyWeek(tiers, run, misses)
      // Only a miss with no shield left restarts the streak.
      const broken = misses > 0 && run.shields === 0
      run = r.run
      collect(r.earned, run)
      runDays = broken ? 0 : runDays + daysDone.length
      continue
    }

    const doneToday = firstByDay.has(input.today)
    const remainingDays = diffDays(input.today, we) + (doneToday ? 0 : 1)
    const stillNeeded = Math.max(0, quota - daysDone.length)
    const lockedMisses = Math.max(0, stillNeeded - remainingDays)
    const cost: 'none' | 'shield' | 'drop' = lockedMisses === 0 ? 'none' : run.shields > 0 ? 'shield' : 'drop'
    const currentWeek = { ...summary, remainingDays, lockedMisses, stillNeeded, cost }

    // Quota met: this week can no longer take a miss, so it counts now.
    const r = stillNeeded === 0 ? applyWeek(tiers, run, 0) : lockedMisses > 0 ? applyWeek(tiers, run, lockedMisses) : { run, earned: [] as TierId[] }
    if (stillNeeded === 0) collect(r.earned, r.run)
    return {
      hasGoal: true,
      goal: goalOn(goals, input.today),
      weeks,
      currentWeek,
      tiers: view(r.run),
      streakDays: cost === 'drop' ? 0 : runDays + daysDone.length,
      xp,
      milestones,
      xpBySessionId,
      ...summaryOf(run, r.run),
    }
  }

  // Unreachable in practice (loop always ends on the current week), kept safe.
  return {
    hasGoal: true,
    goal: goalOn(goals, input.today),
    weeks,
    currentWeek: null,
    tiers: view(run),
    streakDays: runDays,
    xp,
    milestones,
    xpBySessionId,
    ...summaryOf(run),
  }
}
