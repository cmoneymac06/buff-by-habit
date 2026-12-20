import { afterEach, describe, expect, it } from 'vitest'
import { buildBackup, parseBackup } from './backup'
import { allEquipment, allExercises, customEquipmentId, equipmentLabel, exerciseById, isWeighted, setCustomExercises } from './exercises'
import { eligibleExercises, generateDay } from './generator'
import { latestCustomExercises, suggestAdditions } from './splits'
import type { CustomExercise, PlanPreferences } from './types'

const meta = (n: number) => ({ id: `r${n}`, userId: 'u', deviceId: 'd', createdAt: new Date(2026, 0, n).toISOString() })
const cx = (n: number, over: Partial<CustomExercise> = {}): CustomExercise => ({
  ...meta(n), exerciseId: 'ex1', name: 'Hack squat', focus: 'legs', equipment: ['hack_machine'],
  equipmentLabels: { hack_machine: 'Hack squat machine' }, unit: 'reps', weighted: true, ...over,
})
const prefs = (equipment: string[]) => ({ equipment, level: 'intermediate' as const, limitations: [], favorites: [], avoid: [] })

afterEach(() => setCustomExercises([]))

describe('built-in equipment', () => {
  it('smith machine exercises need the smith machine and log weight', () => {
    expect(eligibleExercises(prefs([])).some((x) => x.id === 'smith_squat')).toBe(false)
    const owned = eligibleExercises(prefs(['smith_machine']))
    expect(owned.some((x) => x.id === 'smith_squat')).toBe(true)
    expect(isWeighted(exerciseById('smith_squat'))).toBe(true)
    // needs a bench too
    expect(owned.some((x) => x.id === 'smith_bench_press')).toBe(false)
    expect(eligibleExercises(prefs(['smith_machine', 'bench'])).some((x) => x.id === 'smith_bench_press')).toBe(true)
  })
  it('bodyweight and band work does not log weight; a bodyweight smith row is opt-out', () => {
    expect(isWeighted(exerciseById('pushup'))).toBe(false)
    expect(isWeighted(exerciseById('band_row'))).toBe(false)
    expect(isWeighted(exerciseById('smith_inverted_row'))).toBe(false)
    expect(isWeighted(exerciseById('db_row'))).toBe(true)
  })
  it('every focus still has a bodyweight option', () => {
    for (const f of ['push', 'legs', 'pull', 'core'] as const) {
      expect(eligibleExercises(prefs([])).some((x) => x.focus === f)).toBe(true)
    }
  })
})

describe('custom exercises', () => {
  it('resolve by id, join the pool, and carry their own equipment', () => {
    expect(exerciseById('ex1')).toBeUndefined()
    setCustomExercises([cx(1)])
    expect(exerciseById('ex1')?.name).toBe('Hack squat')
    expect(isWeighted(exerciseById('ex1'))).toBe(true)
    expect(allExercises().some((x) => x.id === 'ex1')).toBe(true)
    expect(allEquipment()).toContain('hack_machine')
    expect(equipmentLabel('hack_machine')).toBe('Hack squat machine')
    expect(eligibleExercises(prefs([])).some((x) => x.id === 'ex1')).toBe(false)
    expect(eligibleExercises(prefs(['hack_machine'])).some((x) => x.id === 'ex1')).toBe(true)
  })
  it('a non-weight exercise does not log weight', () => {
    setCustomExercises([cx(1, { equipment: [], weighted: false })])
    expect(isWeighted(exerciseById('ex1'))).toBe(false)
  })
  it('the latest version wins and a deleted one stays resolvable but leaves the pool', () => {
    const records = [cx(1), cx(2, { name: 'Hack squat 2', deleted: true })]
    const all = latestCustomExercises(records)
    expect(all).toHaveLength(1)
    setCustomExercises(all.filter((x) => !x.deleted), all)
    expect(exerciseById('ex1')?.name).toBe('Hack squat 2')
    expect(allExercises().some((x) => x.id === 'ex1')).toBe(false)
  })
  it('the generator picks them first for their day', () => {
    setCustomExercises([cx(1)])
    const day = generateDay('legs', prefs(['hack_machine']) as unknown as PlanPreferences, 20, 0, () => 'day')
    expect(day.exercises[0].exerciseId).toBe('ex1')
  })
  it('equipment ids from typed names are stable and safe', () => {
    expect(customEquipmentId('Sled / Prowler!')).toBe('custom_sled_prowler')
    expect(customEquipmentId('!!!')).toBe('custom_item')
  })
})

describe('backup', () => {
  const profile = { userId: 'u', deviceId: 'd', timezone: 'UTC', createdAt: new Date().toISOString() }
  const base = { profile, goals: [], sessions: [], sessionDetails: [], preferences: [], plans: [] }
  it('round-trips custom exercises and accepts older backups without them', () => {
    const b = parseBackup(JSON.stringify(buildBackup({ ...base, customExercises: [cx(1)] })))
    expect(b.customExercises).toHaveLength(1)
    expect(parseBackup(JSON.stringify(buildBackup(base))).customExercises).toBeUndefined()
  })
  it('rejects custom exercises from another user', () => {
    const bad = buildBackup({ ...base, customExercises: [{ ...cx(1), userId: 'someone-else' }] })
    expect(() => parseBackup(JSON.stringify(bad))).toThrow()
  })
})

describe('suggested additions', () => {
  it('suggests doable exercises for the day, not already in it, up to four', () => {
    const out = suggestAdditions(['push'], prefs([]), ['pushup'])
    expect(out.length).toBeLessThanOrEqual(4)
    expect(out.length).toBeGreaterThan(0)
    for (const x of out) { expect(x.focus).toBe('push'); expect(x.id).not.toBe('pushup'); expect(x.equipment).toEqual([]) }
  })
  it('puts the user\'s own exercises first', () => {
    setCustomExercises([cx(1, { focus: 'push', equipment: [], name: 'Mine' })])
    expect(suggestAdditions(['push'], prefs([]), [])[0].name).toBe('Mine')
  })
  it('covers every group for a mixed day', () => {
    const out = suggestAdditions(null, prefs([]), [], 12)
    expect(new Set(out.map((x) => x.focus)).size).toBeGreaterThan(1)
  })
})
