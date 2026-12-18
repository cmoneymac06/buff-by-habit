import { describe, expect, it } from 'vitest'
import { buildBackup, parseBackup } from './backup'
import { exerciseById } from './exercises'
import { eligibleExercises, generatePlanDays, rotationFor, type PrefsInput } from './generator'
import {
  BUILT_IN_SPLITS, coverageCheck, currentSavedSplits, daysFromBuiltIn, daysFromSaved, frequencyLine,
  pullWithoutBar, recommendedSplit, savedSplitFromPlan, timesPerWeek,
} from './splits'
import type { PlanDay, PlanVersion, SavedSplit } from './types'

let seq = 0
const newId = () => `s${seq++}`
const prefs = (over: Partial<PrefsInput> = {}): PrefsInput => ({ equipment: [], level: 'intermediate', limitations: [], favorites: [], avoid: [], ...over })
const meta = (id: string, createdAt: string) => ({ id, userId: 'u1', deviceId: 'd1', createdAt })
const plan = (days: PlanDay[]): PlanVersion => ({ ...meta('p1', '2026-01-01T00:00:00Z'), days, basis: { minutes: 20, daysPerWeek: 4 }, source: 'generated' })

describe('built-in splits', () => {
  it('recommend the same rotation the app has always chosen', () => {
    for (const d of [1, 2, 3, 4, 5, 6, 7]) {
      expect(recommendedSplit(d).cycle(d)).toEqual(rotationFor(d))
    }
  })
  it('generate one day per entry in the cycle, with that focus', () => {
    for (const s of BUILT_IN_SPLITS) {
      const days = daysFromBuiltIn(s, prefs({ equipment: ['pullup_bar'] }), 20, 4)
      expect(days.map((d) => d.focus)).toEqual(s.cycle(4))
      expect(days.every((d) => d.exercises.length > 0)).toBe(true)
    }
  })
  it('upper days mix pushing and pulling, lower days mix legs and core', () => {
    const [upper, lower] = daysFromBuiltIn(BUILT_IN_SPLITS.find((s) => s.id === 'upper_lower')!, prefs({ equipment: ['pullup_bar'] }), 20, 4)
    const focuses = (d: PlanDay) => new Set(d.exercises.map((p) => exerciseById(p.exerciseId)!.focus))
    expect(focuses(upper)).toEqual(new Set(['push', 'pull']))
    expect(focuses(lower)).toEqual(new Set(['legs', 'core']))
    expect(new Set(upper.exercises.map((p) => p.exerciseId)).size).toBe(upper.exercises.length)
  })
  it('reports how often each muscle group is trained', () => {
    expect(timesPerWeek(['upper', 'lower'], 4)).toEqual({ push: 2, pull: 2, legs: 2, core: 2 })
    expect(timesPerWeek(['push', 'pull', 'legs'], 3)).toEqual({ push: 1, pull: 1, legs: 1, core: 0 })
    expect(frequencyLine(['push', 'legs', 'pull', 'core'], 4)).toBe('Push 1× · Pull 1× · Legs 1× · Core 1×')
  })
})

describe('no pull-up bar', () => {
  it('still gives a pull day real pulling work without a bar', () => {
    const p = prefs()
    const [pull] = generatePlanDays({ prefs: p, minutes: 20, daysPerWeek: 3, focuses: ['pull'], newId })
    expect(pull.focus).toBe('pull')
    const used = pull.exercises.map((x) => exerciseById(x.exerciseId)!)
    expect(used.every((x) => x.focus === 'pull' && !x.equipment.includes('pullup_bar'))).toBe(true)
    expect(used.length).toBeGreaterThanOrEqual(2)
  })
  it('has bodyweight pull options beyond table rows and supermans', () => {
    const ids = eligibleExercises(prefs()).filter((x) => x.focus === 'pull').map((x) => x.id)
    expect(ids).toEqual(expect.arrayContaining(['inverted_row', 'superman', 'reverse_snow_angel', 'towel_row']))
  })
  it('only flags splits that train pulling, and only without a bar', () => {
    expect(pullWithoutBar(['push', 'pull', 'legs'], [])).toBe(true)
    expect(pullWithoutBar(['upper', 'lower'], [])).toBe(true)
    expect(pullWithoutBar(['push', 'legs', 'core'], [])).toBe(false)
    expect(pullWithoutBar(['push', 'pull'], ['pullup_bar'])).toBe(false)
  })
})

describe('coverage check', () => {
  it('is quiet for the default plan', () => {
    const days = generatePlanDays({ prefs: prefs({ equipment: ['pullup_bar'] }), minutes: 20, daysPerWeek: 5, newId })
    expect(coverageCheck(days)).toEqual([])
  })
  it('flags a missing muscle group and push/pull imbalance', () => {
    const days = daysFromBuiltIn(BUILT_IN_SPLITS.find((s) => s.id === 'ppl')!, prefs(), 20, 3).filter((d) => d.focus !== 'pull')
    expect(coverageCheck(days).map((n) => n.text).join(' ')).toMatch(/pulling/)
  })
  it('flags a rotation that repeats the same focus when it restarts', () => {
    const base = daysFromBuiltIn(BUILT_IN_SPLITS.find((s) => s.id === 'ppl')!, prefs({ equipment: ['pullup_bar'] }), 20, 3)
    const text = coverageCheck([...base, { ...base[0], id: 'again' }]).map((n) => n.text).join(' ')
    expect(text).toMatch(/back to back/)
  })
})

describe('saved splits', () => {
  const days = daysFromBuiltIn(BUILT_IN_SPLITS.find((s) => s.id === 'ppl')!, prefs({ equipment: ['pullup_bar'] }), 20, 3)

  it('snapshot the plan under a stable split id, with a default name', () => {
    const s = savedSplitFromPlan(meta('r1', '2026-02-01T00:00:00Z'), '  Pull focus ', plan(days))
    expect(s.splitId).toBe('r1')
    expect(s.name).toBe('Pull focus')
    expect(savedSplitFromPlan(meta('r2', '2026-02-01T00:00:00Z'), '   ', plan(days)).name).toBe('My split')
    expect(s.days.map((d) => d.focus)).toEqual(['push', 'pull', 'legs'])
  })
  it('keep only the latest version of each, and drop deleted ones', () => {
    const a = savedSplitFromPlan(meta('a1', '2026-02-01T00:00:00Z'), 'A', plan(days))
    const b = savedSplitFromPlan(meta('b1', '2026-02-02T00:00:00Z'), 'B', plan(days))
    const renamed: SavedSplit = { ...a, id: 'a2', createdAt: '2026-02-03T00:00:00Z', name: 'A renamed' }
    const deleted: SavedSplit = { ...b, id: 'b2', createdAt: '2026-02-04T00:00:00Z', deleted: true }
    expect(currentSavedSplits([a, b]).map((s) => s.name)).toEqual(['A', 'B'])
    expect(currentSavedSplits([deleted, renamed, b, a]).map((s) => s.name)).toEqual(['A renamed'])
  })
  it('apply with new ids, keeping the exercises the user can still do', () => {
    const s = savedSplitFromPlan(meta('r1', '2026-02-01T00:00:00Z'), 'Mine', plan(days))
    const out = daysFromSaved(s, prefs({ equipment: ['pullup_bar'] }), 20, newId)
    expect(out.map((d) => d.exercises)).toEqual(days.map((d) => d.exercises))
    expect(out.every((d, i) => d.id !== days[i].id)).toBe(true)
  })
  it('rebuild a day from its focus when the equipment is gone', () => {
    const barOnly: PlanDay = { id: 'x', focus: 'pull', style: 'circuit', exercises: [{ exerciseId: 'pullup', sets: 3, reps: 6 }, { exerciseId: 'chinup', sets: 3, reps: 5 }] }
    const s = savedSplitFromPlan(meta('r1', '2026-02-01T00:00:00Z'), 'Bar', plan([barOnly]))
    const [out] = daysFromSaved(s, prefs(), 20, newId)
    expect(out.focus).toBe('pull')
    expect(out.exercises.length).toBeGreaterThan(0)
    expect(out.exercises.every((p) => exerciseById(p.exerciseId)!.equipment.length === 0)).toBe(true)
  })
})

describe('backup with saved splits', () => {
  const profile = { userId: 'u1', deviceId: 'd1', timezone: 'UTC', createdAt: '2026-01-01T00:00:00Z' }
  const base = { profile, goals: [], sessions: [], sessionDetails: [], preferences: [], plans: [] }
  it('round-trips them', () => {
    const s = savedSplitFromPlan(meta('r1', '2026-02-01T00:00:00Z'), 'Mine', plan([]))
    expect(parseBackup(JSON.stringify(buildBackup({ ...base, savedSplits: [s] }))).savedSplits).toEqual([s])
  })
  it('still reads backups made before saved splits existed', () => {
    const old = JSON.stringify(buildBackup(base))
    expect(parseBackup(old).savedSplits ?? []).toEqual([])
  })
  it("rejects saved splits that belong to someone else", () => {
    const s = { ...savedSplitFromPlan(meta('r1', '2026-02-01T00:00:00Z'), 'Mine', plan([])), userId: 'other' }
    expect(() => parseBackup(JSON.stringify(buildBackup({ ...base, savedSplits: [s] })))).toThrow(/damaged/)
  })
})
