import { describe, expect, it } from 'vitest'
import { adjustOne, adjustRows, applyChoices, currentWeight, setPlannedWeight, type AdjustContext } from './adjust'
import type { PlanDay, Session, SessionDetail } from './types'

const prefs = { equipment: ['dumbbells', 'bench'], level: 'intermediate' as const, limitations: [], favorites: [], avoid: [] }
const session = (id: string, startedAt: string): Session => ({ id, userId: 'u', deviceId: 'd', createdAt: startedAt, startedAt, endedAt: startedAt, timezone: 'UTC', dateKey: startedAt.slice(0, 10), plannedSeconds: 1200, elapsedSeconds: 1200, completed: true })
const detail = (sessionId: string, weight: number): SessionDetail => ({
  sessionId, userId: 'u', planVersionId: 'p', planDayId: 'd1', focus: 'push', tooLight: false,
  exercises: [{ exerciseId: 'db_bench_press', name: 'Dumbbell bench press', sets: 3, reps: 8, unit: 'reps', status: 'done', setsDone: 3, bonusRound: 0, weight, weightUnit: 'lb' }],
})
const day: PlanDay = {
  id: 'd1', focus: 'push',
  exercises: [
    { exerciseId: 'db_bench_press', sets: 3, reps: 8 },
    { exerciseId: 'incline_pushup', sets: 3, reps: 18 },
    { exerciseId: 'squat', sets: 3, reps: 15 },
  ],
}
const ctx = (over: Partial<AdjustContext> = {}): AdjustContext => ({
  level: 'intermediate', prefs, weightUnit: 'lb',
  sessions: [session('s1', '2026-01-01T10:00:00Z')], details: [detail('s1', 30)], ...over,
})

describe('weight', () => {
  it('starts from the last logged weight', () => expect(currentWeight(day.exercises[0], ctx())).toBe(30))
  it('uses the plan target when it is higher', () => expect(currentWeight({ ...day.exercises[0], weight: 40, weightUnit: 'lb' }, ctx())).toBe(40))
  it('ignores a plan target below what was logged, and one in another unit', () => {
    expect(currentWeight({ ...day.exercises[0], weight: 20, weightUnit: 'lb' }, ctx())).toBe(30)
    expect(currentWeight({ ...day.exercises[0], weight: 99, weightUnit: 'kg' }, ctx())).toBe(30)
  })
  it('+ weight adds one step and leaves reps alone', () => {
    expect(adjustOne(day, day.exercises[0], 'weight', ctx())).toMatchObject({ weight: 35, weightUnit: 'lb', reps: 8, sets: 3 })
  })
  it('does nothing for bodyweight moves or when no weight was ever logged', () => {
    expect(adjustOne(day, day.exercises[2], 'weight', ctx())).toBe(day.exercises[2])
    expect(adjustOne(day, day.exercises[0], 'weight', ctx({ sessions: [], details: [] }))).toBe(day.exercises[0])
  })
})

describe('reps and harder', () => {
  it('+ reps changes only that exercise', () => {
    const out = applyChoices(day, { squat: 'reps' }, ctx())
    expect(out.exercises[2].reps).toBe(17)
    expect(out.exercises[0]).toEqual(day.exercises[0])
    expect(out.exercises[1]).toEqual(day.exercises[1])
  })
  it('− reps lowers by a step, never below 1', () => {
    expect(adjustOne(day, day.exercises[2], 'lessReps', ctx()).reps).toBe(13)
    expect(adjustOne(day, { ...day.exercises[2], reps: 1 }, 'lessReps', ctx()).reps).toBe(1)
  })
  it('harder swaps the move when ready and drops its weight', () => {
    const out = adjustOne(day, day.exercises[1], 'harder', ctx())
    expect(out.exerciseId).toBe('pushup')
    expect(adjustOne(day, day.exercises[2], 'harder', ctx())).toBe(day.exercises[2])
  })
  it('keep changes nothing', () => expect(applyChoices(day, { squat: 'keep' }, ctx())).toEqual(day))
})

describe('rows', () => {
  it('says what each exercise can do and has nothing suggested by default', () => {
    const rows = adjustRows(day, undefined, ctx())
    expect(rows.map((r) => r.can.weight)).toEqual([true, false, false])
    expect(rows[1].can.harder).toBe(true)
    expect(rows[2].can.harder).toBe(false)
    expect(rows.every((r) => r.suggested === 'keep')).toBe(true)
    expect(rows[0].now).toBe('3×8 · 30 lb')
    expect(rows[0].next.weight).toBe('35 lb')
  })
})

describe('set weight', () => {
  it('sets a starting weight even with nothing logged, and clears it at zero', () => {
    const none = ctx({ sessions: [], details: [] })
    const set = setPlannedWeight(day.exercises[0], 45, 'lb')
    expect(set).toMatchObject({ weight: 45, weightUnit: 'lb' })
    expect(currentWeight(set, none)).toBe(45)
    expect(adjustOne(day, set, 'weight', none).weight).toBe(50)
    expect(setPlannedWeight(set, 0, 'lb').weight).toBeUndefined()
  })
  it('ignores bodyweight exercises', () => expect(setPlannedWeight(day.exercises[2], 20, 'lb').weight).toBeUndefined())
})
