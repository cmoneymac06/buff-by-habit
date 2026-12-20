import { describe, expect, it } from 'vitest'
import { addDays, weekdayOf } from './dates'
import { evaluate } from './streak'
import type { DateKey, GoalVersion, Session, Weekday } from './types'

const MON = '2026-01-05' // a Monday
const WEEKDAYS5: Weekday[] = [0, 1, 2, 3, 4]

let n = 0
function goal(effectiveFrom: DateKey, plannedWeekdays: Weekday[] = WEEKDAYS5, createdAt = '2026-01-01T00:00:00Z'): GoalVersion {
  return { id: `g${n++}`, userId: 'u', deviceId: 'd', createdAt, effectiveFrom, plannedWeekdays, minutesPerWorkout: 20 }
}
function session(dateKey: DateKey, completed = true): Session {
  const id = `s${n++}`
  return {
    id, userId: 'u', deviceId: 'd', createdAt: `${dateKey}T12:00:00Z`, startedAt: `${dateKey}T12:00:00Z`,
    endedAt: `${dateKey}T12:20:00Z`, timezone: 'UTC', dateKey, plannedSeconds: 1200,
    elapsedSeconds: completed ? 1200 : 300, completed,
  }
}
/** A perfect week: sessions on `count` days starting from `weekStart`. */
function week(weekStart: DateKey, count = 5): Session[] {
  return Array.from({ length: count }, (_, i) => session(addDays(weekStart, i)))
}
const weeksFrom = (start: DateKey, perWeek: number[]) => perWeek.flatMap((c, i) => week(addDays(start, i * 7), c))
const tier = (e: ReturnType<typeof evaluate>, id: string) => e.tiers.find((t) => t.id === id)!

describe('dates', () => {
  it('uses Monday-based weekdays', () => {
    expect(weekdayOf(MON)).toBe(0)
    expect(weekdayOf('2026-01-11')).toBe(6)
  })
})

describe('no goal', () => {
  it('returns an empty evaluation', () => {
    const e = evaluate({ goals: [], sessions: [], today: MON })
    expect(e.hasGoal).toBe(false)
    expect(e.xp).toBe(0)
  })
})

describe('current week', () => {
  it('tracks progress and what is still needed', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: week(MON, 2), today: addDays(MON, 2) }) // Wed, none today
    expect(e.currentWeek!.daysDone).toHaveLength(2)
    expect(e.currentWeek!.stillNeeded).toBe(3)
    expect(e.currentWeek!.remainingDays).toBe(5) // Wed..Sun
    expect(e.currentWeek!.lockedMisses).toBe(0)
  })

  it('locks a miss once the quota is unreachable', () => {
    // Friday, zero sessions: Fri+Sat+Sun = 3 days left but 5 needed.
    const e = evaluate({ goals: [goal(MON)], sessions: [], today: addDays(MON, 4) })
    expect(e.currentWeek!.lockedMisses).toBe(2)
    expect(tier(e, 'week').atRisk).toBe(true)
    expect(e.streakDays).toBe(0)
  })

  it('does not count today as remaining once done', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 4) })
    expect(e.currentWeek!.stillNeeded).toBe(0)
    expect(e.currentWeek!.lockedMisses).toBe(0)
    expect(e.streakDays).toBe(5)
  })

  it('ignores incomplete sessions', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: [session(MON, false)], today: MON })
    expect(e.currentWeek!.daysDone).toHaveLength(0)
    expect(e.xp).toBe(0)
  })

  it('counts multiple sessions on one day once', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: [session(MON), session(MON)], today: MON })
    expect(e.currentWeek!.daysDone).toHaveLength(1)
  })
})

describe('week tier', () => {
  it('survives clean weeks and counts a streak', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5]), today: addDays(MON, 21) })
    expect(tier(e, 'week').streakWeeks).toBe(3)
    expect(tier(e, 'week').completions).toBe(3)
    expect(e.streakDays).toBe(15)
  })

  it('a single missed workout resets the week streak', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 4, 5]), today: addDays(MON, 21) })
    // Reset after week 2 (the failing week is lost), week 3 clean => 1.
    expect(tier(e, 'week').streakWeeks).toBe(1)
    expect(e.streakDays).toBe(5)
    expect(tier(e, 'week').completions).toBe(2)
  })

  it('rest days and swapping days are free', () => {
    // Quota is 5, done on Mon, Tue, Thu, Sat, Sun: still clean.
    const days = [0, 1, 3, 5, 6].map((i) => session(addDays(MON, i)))
    const e = evaluate({ goals: [goal(MON)], sessions: days, today: addDays(MON, 7) })
    expect(tier(e, 'week').streakWeeks).toBe(1)
  })
})

describe('forgiveness tiers', () => {
  it('month survives 2 misses but resets on the 3rd within the window', () => {
    // 4-week window; one miss each in weeks 1 and 2 keeps the month alive.
    let e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [4, 4, 5]), today: addDays(MON, 21) })
    expect(tier(e, 'month').streakWeeks).toBe(3)
    expect(tier(e, 'month').windowMisses).toBe(2)
    expect(tier(e, 'week').streakWeeks).toBe(1)

    // A third miss kills the month.
    e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [4, 4, 4]), today: addDays(MON, 21) })
    expect(tier(e, 'month').streakWeeks).toBe(0)
  })

  it('completing the month window is permanent and refreshes the window', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [4, 5, 5, 5, 5]), today: addDays(MON, 35) })
    const m = tier(e, 'month')
    expect(m.completions).toBe(1)
    expect(m.streakWeeks).toBe(5)
    expect(m.windowWeeks).toBe(1)
    expect(m.windowMisses).toBe(0)
    expect(m.active).toBe(true)
  })

  it('a reset never removes earlier completions', () => {
    const per = [5, 5, 5, 5, 0, 0, 0] // month completed, then a collapse
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, per), today: addDays(MON, 49) })
    expect(tier(e, 'month').completions).toBe(1)
    expect(tier(e, 'week').streakWeeks).toBe(0)
    expect(tier(e, 'week').longestStreakWeeks).toBe(4)
  })

  it('a long clean run completes the quarter', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, Array(13).fill(5)), today: addDays(MON, 13 * 7) })
    expect(tier(e, 'quarter').completions).toBe(1)
    expect(tier(e, 'month').completions).toBe(3)
  })

  it('missing a full week costs the week but not the year', () => {
    const per = Array(10).fill(5)
    per[4] = 0 // 5 misses in one week
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, per), today: addDays(MON, 70) })
    expect(tier(e, 'week').streakWeeks).toBe(5)
    expect(tier(e, 'month').streakWeeks).toBeLessThan(10)
    expect(tier(e, 'year').streakWeeks).toBe(10)
  })
})

describe('inactivity', () => {
  it('weeks with no sessions are misses', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: [], today: addDays(MON, 14) })
    expect(e.weeks.filter((w) => w.finished).every((w) => w.misses === 5)).toBe(true)
  })
})

describe('goal versions', () => {
  it('starting mid-week only owes the planned days from the start day on', () => {
    // Mon-Fri plan, started Friday: only Friday was ever a workout day this week, so quota is 1.
    const fri = addDays(MON, 4)
    const done = evaluate({ goals: [goal(fri)], sessions: [session(fri)], today: addDays(MON, 6) })
    expect(done.weeks[0].quota).toBe(1)
    expect(done.currentWeek!.lockedMisses).toBe(0)
    expect(homeAlert(done)).toBeNull()
    const after = evaluate({ goals: [goal(fri)], sessions: [session(fri)], today: addDays(MON, 7) })
    expect(tier(after, 'week').streakWeeks).toBe(1)
    expect(after.weeks[0].misses).toBe(0)
  })

  it('a late start counts planned days still ahead, and never asks for more than the days left', () => {
    const wed = addDays(MON, 2)
    expect(evaluate({ goals: [goal(wed)], sessions: [], today: wed }).weeks[0].quota).toBe(3) // Wed, Thu, Fri
    const sat = addDays(MON, 5)
    expect(evaluate({ goals: [goal(sat)], sessions: [], today: sat }).weeks[0].quota).toBe(1) // nothing planned left: just 1
    // Planned weekends: Sat+Sun of 2 days left.
    expect(evaluate({ goals: [goal(sat, [5, 6])], sessions: [], today: sat }).weeks[0].quota).toBe(2)
  })

  it('a full first week is unchanged', () => {
    expect(evaluate({ goals: [goal(MON)], sessions: [], today: MON }).weeks[0].quota).toBe(5)
  })

  it('a changed goal does not rewrite past weeks', () => {
    const goals = [goal(MON, WEEKDAYS5), goal(addDays(MON, 14), [0, 2, 4], '2026-01-10T00:00:00Z')]
    const sessions = weeksFrom(MON, [5, 5, 3, 3])
    const e = evaluate({ goals, sessions, today: addDays(MON, 28) })
    expect(e.weeks.map((w) => w.quota)).toEqual([5, 5, 3, 3, 3])
    expect(tier(e, 'week').streakWeeks).toBe(4)
  })

  it('latest created version wins on the same effective date', () => {
    const a = goal(MON, [0, 1, 2], '2026-01-01T00:00:00Z')
    const b = goal(MON, [0, 1, 2, 3, 4, 5], '2026-01-02T00:00:00Z')
    const e = evaluate({ goals: [b, a], sessions: [], today: MON })
    expect(e.goal!.id).toBe(b.id)
  })
})

describe('xp and multiplier', () => {
  it('gives base xp with no active tiers', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: [session(MON)], today: MON })
    expect(e.xp).toBe(100)
    expect(e.xpMultiplier).toBe(1)
  })

  it('compounds with active tiers', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5, 5, 5]), today: addDays(MON, 35) })
    // After a full month streak: 1 + 0.2 (week) + 0.3 (month) = 1.5
    expect(e.xpMultiplier).toBe(1.5)
    const last = e.currentWeek!
    expect(last.daysDone).toHaveLength(0)
  })

  it('resets the multiplier but never loses xp on a miss', () => {
    const clean = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5]), today: addDays(MON, 14) })
    const broken = evaluate({ goals: [goal(MON)], sessions: [...weeksFrom(MON, [5, 5]), ...week(addDays(MON, 14), 2)], today: addDays(MON, 28) })
    expect(broken.xp).toBeGreaterThanOrEqual(clean.xp)
    expect(broken.xpMultiplier).toBe(1)
  })

  it('pays a bonus for days beyond the quota', () => {
    const e = evaluate({ goals: [goal(MON, [0, 1])], sessions: week(MON, 3), today: addDays(MON, 3) })
    expect(Object.keys(e.xpBySessionId)).toHaveLength(3)
    // 100 + 100 + 125 workout XP, plus the 100 XP Week milestone for meeting the quota.
    expect(e.xp).toBe(100 + 100 + 125 + 100)
  })

  it('only the first completed session of a day earns xp', () => {
    const a = session(MON), b = session(MON)
    const e = evaluate({ goals: [goal(MON)], sessions: [a, b], today: MON })
    expect(e.xp).toBe(100)
  })
})

describe('milestones', () => {
  it('fires the Week milestone the moment the quota is met, not at week end', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: week(MON, 4), today: addDays(MON, 3) })
    expect(e.milestones).toEqual([])
    const done = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 4) })
    expect(done.milestones.map((m) => m.id)).toEqual(['week:1'])
    expect(tier(done, 'week').streakWeeks).toBe(1)
  })

  it('fires Week and Month together on the last workout of the 4th clean week', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5, 5]), today: addDays(MON, 25) })
    expect(e.milestones.map((m) => m.id)).toEqual(['week:1', 'week:2', 'week:3', 'week:4', 'month:1'])
    expect(e.milestones.at(-1)!.weekStart).toBe(addDays(MON, 21))
  })

  it('does not fire again for the same week once it has finished', () => {
    const a = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 4) })
    const b = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 10) })
    expect(b.milestones.map((m) => m.id)).toEqual(a.milestones.map((m) => m.id))
  })

  it('pays one-off milestone XP that the multiplier does not touch', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 4) })
    expect(e.xp).toBe(500 + 100)
  })

  it('keeps completed milestones after a reset and keeps counting', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5, 5, 0, 5, 5, 5, 5]), today: addDays(MON, 63) })
    // Month 1 is kept; the collapse resets the streak; four clean weeks earn month 2.
    const months = e.milestones.filter((m) => m.tier === 'month')
    expect(months.map((m) => m.id)).toEqual(['month:1', 'month:2'])
    expect(months[1].weekStart).toBe(addDays(MON, 56))
    expect(tier(e, 'month').completions).toBe(2)
  })

  it('a week with a miss gives no Week milestone', () => {
    const e = evaluate({ goals: [goal(MON)], sessions: week(MON, 4), today: addDays(MON, 7) })
    expect(e.milestones).toEqual([])
  })
})

import { homeAlert, livesLeft, neededRestDays, projectedFinish, tierBlocks } from './tierView'

describe('tier view', () => {
  const ev2 = () => evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 4]), today: addDays(MON, 14) }) // week 3 just started

  it('shows finished weeks, this week, then future weeks', () => {
    const blocks = tierBlocks(ev2(), 'month')
    expect(blocks.map((b) => b.state)).toEqual(['clean', 'missed', 'current', 'future'])
    expect(blocks[1].misses).toBe(1)
  })

  it('counts this week once its quota is met', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5]), today: addDays(MON, 11) })
    expect(tierBlocks(ev, 'month').map((b) => b.state)).toEqual(['clean', 'clean', 'future', 'future'])
  })

  it('starts a fresh window after a completion', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5, 5, 5]), today: addDays(MON, 35) })
    // The 4-week month completed; the 5th clean week opens a new window.
    expect(tierBlocks(ev, 'month').map((b) => b.state)).toEqual(['clean', 'current', 'future', 'future'])
  })

  it('shows recent weeks for the week tier', () => {
    const blocks = tierBlocks(ev2(), 'week')
    expect(blocks.map((b) => b.state)).toEqual(['clean', 'missed', 'current'])
  })

  it('reports lives', () => {
    expect(livesLeft(ev2(), 'month')).toEqual({ left: 2, total: 3 })
    expect(livesLeft(ev2(), 'year')).toEqual({ left: 11, total: 12 })
  })

  it('projects the finish date assuming every remaining week is clean', () => {
    // Month window: weeks 1-2 done, week 3 (in progress) and week 4 left. Ends Sunday of week 4.
    expect(projectedFinish(ev2(), 'month')).toBe(addDays(MON, 27))
    const met = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5]), today: addDays(MON, 18) })
    expect(projectedFinish(met, 'month')).toBe(addDays(MON, 27))
  })

  it('has no projection for a tier that is at risk', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: [], today: addDays(MON, 4) })
    expect(projectedFinish(ev, 'week')).toBeNull()
  })
})

describe('home alert', () => {
  it('is quiet when nothing needs attention', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: week(MON, 2), today: addDays(MON, 2) })
    expect(homeAlert(ev)).toBeNull()
  })

  it('warns about lives lost when the week is already short', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: [], today: addDays(MON, 4) })
    const a = homeAlert(ev)!
    expect(a.kind).toBe('danger')
    expect(a.text).toContain('2 lives')
  })

  it('shows the count behind a lost life, and rest days cost nothing', () => {
    // 5-day goal, Sunday, 3 done earlier in the week and nothing today: 2 short with 1 day left.
    const ev = evaluate({ goals: [goal(MON)], sessions: week(MON, 3), today: addDays(MON, 6) })
    const a = homeAlert(ev)!
    expect(a.text).toBe('3 of 5 workouts, 1 day left. This week costs 1 life.')
    // Same week with the 5th planned day done: nothing to warn about, whatever the rest days did.
    const ok = evaluate({ goals: [goal(MON)], sessions: week(MON, 5), today: addDays(MON, 6) })
    expect(homeAlert(ok)).toBeNull()
  })

  it('names the goals that will restart', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: [], today: addDays(MON, 5) }) // Saturday, nothing done: 3 misses locked
    const a = homeAlert(ev)!
    expect(a.kind).toBe('danger')
    expect(a.tier).toBe('month')
    expect(a.text).toContain('Month')
    expect(a.text).toContain('restart')
  })

  it('flags a last life', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [4, 4, 5]), today: addDays(MON, 21) })
    const a = homeAlert(ev)!
    expect(a.kind).toBe('warn')
    expect(a.text).toContain('Month')
  })

  it('teases a checkmark that finishing this week would earn', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5]), today: addDays(MON, 21) })
    const a = homeAlert(ev)!
    expect(a.kind).toBe('good')
    expect(a.text).toContain('Month ✓')
  })

  it('stops teasing once the week is already done', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: weeksFrom(MON, [5, 5, 5, 5]), today: addDays(MON, 25) })
    expect(homeAlert(ev)).toBeNull()
  })
})

import { backupFileName, buildBackup, parseBackup } from './backup'

describe('backup', () => {
  const profile = { userId: 'u', deviceId: 'd', timezone: 'UTC', createdAt: '2026-01-01T00:00:00Z' }
  const base = () => buildBackup({ profile, goals: [goal(MON)], sessions: [session(MON)], sessionDetails: [], preferences: [], plans: [] }, new Date('2026-02-01T12:00:00Z'))

  it('round-trips through JSON', () => {
    const b = base()
    expect(parseBackup(JSON.stringify(b))).toEqual(b)
    expect(backupFileName(new Date('2026-02-01T12:00:00Z'))).toBe('streak-backup-2026-02-01.json')
  })
  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(/isn't a Streak backup/)
    expect(() => parseBackup('{"app":"other"}')).toThrow(/isn't a Streak backup/)
    expect(() => parseBackup(JSON.stringify({ ...base(), version: 2 }))).toThrow(/newer version/)
    expect(() => parseBackup(JSON.stringify({ ...base(), sessions: 'x' }))).toThrow(/damaged/)
  })
  it("rejects records that belong to a different user", () => {
    const b = base()
    b.sessions[0].userId = 'someone-else'
    expect(() => parseBackup(JSON.stringify(b))).toThrow(/damaged/)
  })
})

describe('week dots', () => {
  it('turns upcoming rest days into workout days when too few planned days are left', () => {
    // Started Friday on a Mon-Fri plan; it is Saturday and nothing is done: 1 workout owed, no planned day left.
    const fri = addDays(MON, 4), sat = addDays(MON, 5)
    const ev = evaluate({ goals: [goal(fri)], sessions: [], today: sat })
    const cw = ev.currentWeek!
    expect(cw.stillNeeded).toBe(1)
    expect([...neededRestDays(cw, WEEKDAYS5, sat)]).toEqual([sat])
  })
  it('leaves rest days alone when the planned days still cover what is needed', () => {
    const ev = evaluate({ goals: [goal(MON)], sessions: week(MON, 2), today: addDays(MON, 2) })
    expect(neededRestDays(ev.currentWeek!, WEEKDAYS5, addDays(MON, 2)).size).toBe(0)
  })
  it('only counts days from today on', () => {
    // Done Mon-Wed, Thursday today: 2 owed (Thu, Fri planned): no rest days needed. Skip Thu and Fri: needs Sat and Sun.
    const sun = addDays(MON, 6)
    const ev = evaluate({ goals: [goal(MON)], sessions: week(MON, 3), today: sun })
    expect([...neededRestDays(ev.currentWeek!, WEEKDAYS5, sun)]).toEqual([sun])
  })
})
