import { addDays } from './dates'
import type { TierId } from './config'
import type { Evaluation } from './streak'
import type { DateKey, Weekday } from './types'

export interface HomeAlert {
  kind: 'danger' | 'warn' | 'good'
  text: string
}

const NAME: Record<TierId, string> = { week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' }
const times = (m: number) => `x${m.toFixed(1)}`

/**
 * The one thing worth interrupting a quiet home screen for, or null.
 * Priority: this week already costs something, then an achievement that
 * finishing this week would earn.
 */
export function homeAlert(ev: Evaluation): HomeAlert | null {
  const cw = ev.currentWeek
  if (!cw) return null

  if (cw.cost !== 'none') {
    const days = cw.remainingDays
    // The numbers say why: workouts done of the weekly number, and the days left to fix it.
    const count = `${cw.daysDone.length} of ${cw.quota} workouts${days > 0 ? `, ${days} ${days === 1 ? 'day' : 'days'} left` : ''}.`
    if (cw.cost === 'shield') return { kind: 'warn', text: `${count} This week uses a shield. ${ev.shields} left after.` }
    return { kind: 'danger', text: `${count} No shields left, so your multiplier drops to ${times(ev.multiplierAfter)}.` }
  }

  if (cw.stillNeeded > 0) {
    // Finishing this week makes the streak one longer: which achievements land on it?
    const next = ev.streakWeeks + 1
    const longest = [...ev.tiers].reverse().find((t) => t.id !== 'week' && next % t.spanWeeks === 0)
    if (longest) return { kind: 'good', text: `Finish this week and you earn ${NAME[longest.id]} ✓.` }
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

/** How bright the flame burns: one step per multiplier step, up to 4. */
export function flameLevel(ev: Evaluation): number {
  return Math.min(4, Math.round((ev.xpMultiplier - 1) / 0.1))
}
