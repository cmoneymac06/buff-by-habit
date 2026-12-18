import { describe, expect, it } from 'vitest'
import { buildRun, completeCurrent, resultsOf, setWeight } from './guided'
import { lastWeight } from './weights'
import type { PlanDay, PlanVersion, Session, SessionDetail } from './types'

const day: PlanDay = { id: 'd1', focus: 'pull', style: 'circuit', exercises: [{ exerciseId: 'db_row', sets: 3, reps: 10 }, { exerciseId: 'superman', sets: 3, reps: 10 }] }
const plan: PlanVersion = { id: 'p1', userId: 'u', deviceId: 'd', createdAt: '2026-01-01T00:00:00Z', days: [day], basis: { minutes: 20, daysPerWeek: 4 }, source: 'generated' }
const session = (id: string, startedAt: string): Session => ({ id, userId: 'u', deviceId: 'd', createdAt: startedAt, startedAt, endedAt: startedAt, timezone: 'UTC', dateKey: startedAt.slice(0, 10), plannedSeconds: 1200, elapsedSeconds: 1200, completed: true })
const detail = (sessionId: string, weight?: number, unit: 'lb' | 'kg' = 'lb'): SessionDetail => ({
  sessionId, userId: 'u', planVersionId: 'p1', planDayId: 'd1', focus: 'pull', tooLight: false,
  exercises: [{ exerciseId: 'db_row', name: 'Dumbbell rows', sets: 3, reps: 10, unit: 'reps', status: 'done', setsDone: 3, bonusRound: 0, ...(weight ? { weight, weightUnit: unit } : {}) }],
})

describe('weights', () => {
  it('finds the most recent logged weight, ignoring sessions without one', () => {
    const sessions = [session('a', '2026-01-01T10:00:00Z'), session('b', '2026-01-03T10:00:00Z'), session('c', '2026-01-05T10:00:00Z')]
    const details = [detail('a', 20), detail('b', 25, 'kg'), detail('c')]
    expect(lastWeight('db_row', sessions, details)).toEqual({ weight: 25, unit: 'kg' })
    expect(lastWeight('pullup', sessions, details)).toBeNull()
  })
  it('pre-fills the start weight and carries a change to the remaining rounds', () => {
    let run = buildRun(plan, day, { db_row: 20 })
    expect(run.items.filter((x) => x.exerciseId === 'db_row').every((x) => x.weight === 20)).toBe(true)
    expect(run.items.find((x) => x.exerciseId === 'superman')!.weight).toBeUndefined()
    run = setWeight(run, 25)
    expect(run.items.filter((x) => x.exerciseId === 'db_row').map((x) => x.weight)).toEqual([25, 25, 25])
  })
  it('only changes rounds still to come, and records the heaviest done weight', () => {
    let run = buildRun(plan, day, { db_row: 20 })
    run = completeCurrent(run, 0.1) // db_row round 1 done at 20
    run = completeCurrent(run, 0.1) // superman round 1
    run = setWeight(run, 25) // db_row round 2 onward
    const rows = run.items.filter((x) => x.exerciseId === 'db_row')
    expect(rows.map((x) => x.weight)).toEqual([20, 25, 25])
    run = completeCurrent(run, 0.2)
    const res = resultsOf(run, 'kg').find((r) => r.exerciseId === 'db_row')!
    expect(res.weight).toBe(25)
    expect(res.weightUnit).toBe('kg')
    expect(resultsOf(run).find((r) => r.exerciseId === 'superman')).not.toHaveProperty('weight')
  })
})
