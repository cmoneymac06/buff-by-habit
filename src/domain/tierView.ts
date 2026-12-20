import { addDays } from './dates'
import type { TierId } from './config'
import type { Evaluation } from './streak'
import type { DateKey, Weekday } from './types'

export type BlockState = 'clean' | 'missed' | 'current' | 'future'

export interface TierBlock {
  state: BlockState
  /** Workouts missed that week (hearts lost). */
  misses: number
  weekStart: DateKey | null
}

/**
 * The weeks of a tier's current window as blocks, oldest first: finished weeks
 * (clean or missed), this week if it has not counted yet, then weeks still to come.
 * The Week tier (one-week window) shows its recent weeks instead.
 */
export function tierBlocks(ev: Evaluation, id: TierId, recentWeeks = 12): TierBlock[] {
  const tier = ev.tiers.find((t) => t.id === id)
  const cw = ev.currentWeek
  if (!tier || !cw) return []

  const counted = ev.weeks.filter((w) => w.finished || (w.weekStart === cw.weekStart && cw.stillNeeded === 0))
  const block = (w: (typeof ev.weeks)[number]): TierBlock => ({ state: w.misses === 0 ? 'clean' : 'missed', misses: w.misses, weekStart: w.weekStart })
  const currentUncounted = cw.stillNeeded > 0
  const out: TierBlock[] = []

  if (tier.spanWeeks === 1) {
    counted.slice(-recentWeeks).forEach((w) => out.push(block(w)))
    if (currentUncounted) out.push({ state: 'current', misses: cw.lockedMisses, weekStart: cw.weekStart })
    return out
  }

  counted.slice(Math.max(0, counted.length - tier.windowWeeks)).forEach((w) => out.push(block(w)))
  if (currentUncounted) out.push({ state: 'current', misses: cw.lockedMisses, weekStart: cw.weekStart })
  while (out.length < tier.spanWeeks) out.push({ state: 'future', misses: 0, weekStart: null })
  return out.slice(0, tier.spanWeeks)
}

/** Lives (hearts) left in the current window. */
export function livesLeft(ev: Evaluation, id: TierId): { left: number; total: number } {
  const t = ev.tiers.find((x) => x.id === id)
  if (!t) return { left: 0, total: 0 }
  return { left: t.atRisk ? 0 : t.resetAtMisses - t.windowMisses, total: t.resetAtMisses }
}

/**
 * The last day of the week in which this tier would complete if every
 * remaining week is clean. Null once the window is already full or at risk.
 */
export function projectedFinish(ev: Evaluation, id: TierId): DateKey | null {
  const t = ev.tiers.find((x) => x.id === id)
  const cw = ev.currentWeek
  if (!t || !cw || t.atRisk) return null
  const weeksLeft = t.spanWeeks - t.windowWeeks
  if (weeksLeft <= 0) return null
  const thisWeekCounted = cw.stillNeeded === 0
  const lastWeekStart = addDays(cw.weekStart, 7 * (thisWeekCounted ? weeksLeft : weeksLeft - 1))
  return addDays(lastWeekStart, 6)
}

export interface HomeAlert {
  kind: 'danger' | 'warn' | 'good'
  /** Which goal to open when the alert is tapped. */
  tier: TierId
  text: string
}

const LONG: readonly TierId[] = ['month', 'quarter', 'year']
const NAME: Record<TierId, string> = { week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' }
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

/**
 * The one thing worth interrupting a quiet home screen for, or null.
 * Priority: this week already costs something, then a goal on its last life,
 * then a checkmark that finishing this week would earn.
 */
export function homeAlert(ev: Evaluation): HomeAlert | null {
  const cw = ev.currentWeek
  if (!cw) return null
  const long = ev.tiers.filter((t) => LONG.includes(t.id))

  if (cw.lockedMisses > 0) {
    const days = cw.remainingDays
    // The numbers say why: workouts done of the weekly number, and the days left to fix it.
    const count = `${cw.daysDone.length} of ${cw.quota} workouts${days > 0 ? `, ${days} ${days === 1 ? 'day' : 'days'} left` : ''}.`
    const resets = long.filter((t) => t.atRisk)
    if (resets.length) {
      return { kind: 'danger', tier: resets[0].id, text: `${count} Your ${list(resets.map((t) => NAME[t.id]))} will restart.` }
    }
    const n = cw.lockedMisses
    return { kind: 'danger', tier: 'month', text: `${count} This week costs ${n} ${n === 1 ? 'life' : 'lives'}.` }
  }

  const last = long.find((t) => livesLeft(ev, t.id).left === 1 && t.resetAtMisses > 1)
  if (last) return { kind: 'warn', tier: last.id, text: `Last life on your ${NAME[last.id]}. One more miss restarts it.` }

  if (cw.stillNeeded > 0) {
    const near = long.filter((t) => t.windowWeeks === t.spanWeeks - 1)
    if (near.length) {
      const top = near[near.length - 1]
      return { kind: 'good', tier: top.id, text: `Finish this week and your ${list(near.map((t) => `${NAME[t.id]} ✓`))} ${near.length > 1 ? 'are' : 'is'} done.` }
    }
  }
  return null
}

/**
 * Upcoming days that are rest days in the plan but will have to be workout days,
 * because fewer planned days are left than workouts still needed (a late start,
 * or planned days already missed). Earliest first. Keeps the week dots honest.
 */
export function neededRestDays(
  week: { weekStart: DateKey; daysDone: readonly DateKey[]; stillNeeded: number },
  planned: readonly Weekday[],
  today: DateKey,
): Set<DateKey> {
  const upcoming = Array.from({ length: 7 }, (_, i) => ({ i: i as Weekday, d: addDays(week.weekStart, i) }))
    .filter(({ d }) => d >= today && !week.daysDone.includes(d))
  const plannedLeft = upcoming.filter(({ i }) => planned.includes(i)).length
  const extra = Math.max(0, week.stillNeeded - plannedLeft)
  return new Set(upcoming.filter(({ i }) => !planned.includes(i)).slice(0, extra).map(({ d }) => d))
}
