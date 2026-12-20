import {
  BASE_XP,
  DEFAULT_TIERS,
  EXTRA_DAY_MULTIPLIER,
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
 *  - Calendar weeks (Mon–Sun). Weekly quota = number of planned weekdays.
 *  - Days are flexible: any `quota` distinct days in the week satisfy it.
 *  - A MISS = quota minus distinct workout days, for a finished week.
 *  - Each tier walks the finished weeks in order. It keeps a window of
 *    `spanWeeks`; misses accumulate inside the window. Hitting
 *    `resetAtMisses` resets the tier's streak. Surviving the window
 *    completes it (a permanent completion) and starts a fresh window.
 *  - A tier is "active" (grants its XP bonus) once its streak has run for at
 *    least `spanWeeks` weeks.
 *  - A week whose quota is already met counts immediately (it can no longer
 *    take a miss), so milestones fire the moment the last workout is done.
 *  - A goal change only affects weeks from its effective date; the goal for
 *    a week is the latest version in effect on that week's Monday. The very
 *    first week uses the first goal. Starting mid-week, only the planned
 *    days from the start day on count (at least 1), so a late start never
 *    costs a life for days that came before the app.
 */

export interface TierState {
  id: TierId
  label: string
  spanWeeks: number
  resetAtMisses: number
  /** Weeks survived since the last reset. */
  streakWeeks: number
  longestStreakWeeks: number
  /** Weeks / misses in the current window. */
  windowWeeks: number
  windowMisses: number
  /** Times this tier has been completed (permanent). */
  completions: number
  active: boolean
  /** True when the in-progress week already has unrecoverable misses. */
  atRisk: boolean
  /** 0..1 progress through the current window (finished weeks only). */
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
  /** XP earned by each session (first completed session of a day only). */
  xpBySessionId: Record<string, number>
}

interface Window {
  streakWeeks: number
  longestStreakWeeks: number
  windowWeeks: number
  windowMisses: number
  completions: number
}

const freshWindow = (): Window => ({
  streakWeeks: 0,
  longestStreakWeeks: 0,
  windowWeeks: 0,
  windowMisses: 0,
  completions: 0,
})

/** Applies one finished week's misses to a tier. Returns the new state. */
function applyWeek(t: TierConfig, w: Window, misses: number): Window {
  const next = { ...w }
  next.windowMisses += misses
  next.windowWeeks += 1
  next.streakWeeks += 1
  if (next.windowMisses >= t.resetAtMisses) {
    next.streakWeeks = 0
    next.windowWeeks = 0
    next.windowMisses = 0
  } else if (next.windowWeeks >= t.spanWeeks) {
    next.completions += 1
    next.windowWeeks = 0
    next.windowMisses = 0
  }
  next.longestStreakWeeks = Math.max(next.longestStreakWeeks, next.streakWeeks)
  return next
}

/** Applies misses from an unfinished week without advancing the week count. */
function applyProvisionalMisses(t: TierConfig, w: Window, misses: number): { w: Window; broken: boolean } {
  if (misses <= 0) return { w, broken: false }
  const windowMisses = w.windowMisses + misses
  if (windowMisses >= t.resetAtMisses) {
    return { w: { ...w, streakWeeks: 0, windowWeeks: 0, windowMisses: 0 }, broken: true }
  }
  return { w: { ...w, windowMisses }, broken: false }
}

const isActive = (t: TierConfig, w: Window) => w.streakWeeks >= t.spanWeeks

export function multiplierFor(tiers: readonly TierConfig[], windows: Record<TierId, Window>): number {
  let m = 1
  for (const t of tiers) if (isActive(t, windows[t.id])) m += t.xpBonus
  return Math.round(m * 100) / 100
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

  const emptyWindows = () =>
    Object.fromEntries(tiers.map((t) => [t.id, freshWindow()])) as Record<TierId, Window>

  const view = (windows: Record<TierId, Window>, atRisk: Partial<Record<TierId, boolean>> = {}): TierState[] =>
    tiers.map((t) => {
      const w = windows[t.id]
      return {
        id: t.id,
        label: t.label,
        spanWeeks: t.spanWeeks,
        resetAtMisses: t.resetAtMisses,
        streakWeeks: w.streakWeeks,
        longestStreakWeeks: w.longestStreakWeeks,
        windowWeeks: w.windowWeeks,
        windowMisses: w.windowMisses,
        completions: w.completions,
        active: isActive(t, w),
        atRisk: !!atRisk[t.id],
        progress: Math.min(1, w.windowWeeks / t.spanWeeks),
      }
    })

  if (!first || input.today < first.effectiveFrom) {
    return {
      hasGoal: !!first,
      goal: goalOn(goals, input.today),
      weeks: [],
      currentWeek: null,
      tiers: view(emptyWindows()),
      streakDays: 0,
      xp: 0,
      milestones: [],
      xpMultiplier: 1,
      xpBySessionId: {},
    }
  }

  // First completed session per day (sorted), used for day counting and XP.
  const firstByDay = new Map<DateKey, Session>()
  for (const s of [...input.sessions]
    .filter((s) => s.completed)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (!firstByDay.has(s.dateKey)) firstByDay.set(s.dateKey, s)
  }

  let windows = emptyWindows()
  const weeks: WeekSummary[] = []
  const xpBySessionId: Record<string, number> = {}
  let xp = 0
  const milestones: Milestone[] = []
  let runDays = 0
  let currentWeek: Evaluation['currentWeek'] = null
  let provisional: Partial<Record<TierId, boolean>> = {}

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
    const mult = multiplierFor(tiers, windows)
    daysDone.forEach((d, i) => {
      const s = firstByDay.get(d)!
      const dayXp = Math.round(BASE_XP * mult * (i >= quota ? EXTRA_DAY_MULTIPLIER : 1))
      xpBySessionId[s.id] = dayXp
      xp += dayXp
    })

    const misses = Math.max(0, quota - daysDone.length)
    const summary: WeekSummary = {
      weekStart: ws,
      quota,
      daysDone,
      misses,
      finished,
      plannedWeekdays: goal.plannedWeekdays,
    }
    weeks.push(summary)

    const collect = (before: Record<TierId, Window>, after: Record<TierId, Window>) => {
      for (const t of tiers) {
        if (after[t.id].completions > before[t.id].completions) {
          const count = after[t.id].completions
          milestones.push({ id: `${t.id}:${count}`, tier: t.id, count, weekStart: ws, xp: t.milestoneXp })
          xp += t.milestoneXp
        }
      }
    }

    if (finished) {
      const before = windows
      windows = Object.fromEntries(tiers.map((t) => [t.id, applyWeek(t, windows[t.id], misses)])) as Record<TierId, Window>
      collect(before, windows)
      // Track workout days in the current week-tier run (the "streak counter").
      runDays = windows.week && windows.week.streakWeeks === 0 ? 0 : runDays + daysDone.length
    } else {
      const doneToday = firstByDay.has(input.today)
      const remainingDays = diffDays(input.today, we) + (doneToday ? 0 : 1)
      const stillNeeded = Math.max(0, quota - daysDone.length)
      const lockedMisses = Math.max(0, stillNeeded - remainingDays)
      currentWeek = { ...summary, remainingDays, lockedMisses, stillNeeded }
      let next = {} as Record<TierId, Window>
      provisional = {}
      if (stillNeeded === 0) {
        // Quota met: this week can no longer take a miss, so it counts now.
        next = Object.fromEntries(tiers.map((t) => [t.id, applyWeek(t, windows[t.id], 0)])) as Record<TierId, Window>
        collect(windows, next)
      } else {
        for (const t of tiers) {
          const r = applyProvisionalMisses(t, windows[t.id], lockedMisses)
          next[t.id] = r.w
          if (r.broken) provisional[t.id] = true
        }
      }
      // Provisional state is for display only; XP multiplier uses `windows`.
      const display = next
      const brokenWeek = !!provisional.week
      const streakDays = brokenWeek ? 0 : runDays + daysDone.length
      return {
        hasGoal: true,
        goal: goalOn(goals, input.today),
        weeks,
        currentWeek,
        tiers: view(display, provisional),
        streakDays,
        xp,
        milestones,
        xpMultiplier: multiplierFor(tiers, windows),
        xpBySessionId,
      }
    }
  }

  // Unreachable in practice (loop always ends on the current week), kept safe.
  return {
    hasGoal: true,
    goal: goalOn(goals, input.today),
    weeks,
    currentWeek,
    tiers: view(windows),
    streakDays: runDays,
    xp,
    milestones,
    xpMultiplier: multiplierFor(tiers, windows),
    xpBySessionId,
  }
}
