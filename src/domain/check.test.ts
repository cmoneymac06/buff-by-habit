import { describe, expect, it } from 'vitest'
import { beginTests, checkStatus, currentMoves, historyOf, logValue, nextTest, previousValue, resultsOf, shouldPrompt, startRun, suggestMoves, warmupLeft, targetFor, testableMoves } from './check'
import type { CheckResult, CheckSetup } from './types'

const res = (sessionId: string, dateKey: string, vals: Record<string, number>): CheckResult => ({
  id: sessionId, userId: 'u', deviceId: 'd', createdAt: dateKey + 'T10:00:00Z', sessionId, dateKey,
  results: Object.entries(vals).map(([exerciseId, value]) => ({ exerciseId, name: exerciseId, unit: 'reps' as const, value })),
})

describe('moves', () => {
  it('suggests a pull-up only with a bar', () => {
    expect(suggestMoves([])).toEqual(['pushup', 'situp', 'squat'])
    expect(suggestMoves(['pullup_bar'])).toEqual(['pushup', 'situp', 'pullup'])
    expect(suggestMoves(['pullup_bar'], 'beginner')).toEqual(['knee_pushup', 'situp', 'squat'])
  })
  it('only offers moves the user can do', () => {
    expect(testableMoves([])).not.toContain('pullup')
    expect(testableMoves(['pullup_bar'])).toContain('pullup')
  })
  it('uses the saved choice, dropping moves that need lost equipment', () => {
    const s: CheckSetup = { id: 'a', userId: 'u', deviceId: 'd', createdAt: '2026-01-01', exerciseIds: ['pushup', 'pullup'] }
    expect(currentMoves([s], ['pullup_bar'])).toEqual(['pushup', 'pullup'])
    // Fewer than two left: fall back to the starter list.
    expect(currentMoves([s], [])).toEqual(['pushup', 'situp', 'squat'])
    expect(currentMoves([], [])).toEqual(['pushup', 'situp', 'squat'])
  })
})

describe('limitations', () => {
  it('leaves out moves that load a joint to go easy on', () => {
    expect(suggestMoves([], 'intermediate', ['neck'])).toEqual(['pushup', 'plank', 'squat'])
    expect(testableMoves([], ['neck'])).not.toContain('situp')
    expect(testableMoves([], [])).toContain('situp')
    expect(currentMoves([], [], 'intermediate', ['neck'])).not.toContain('situp')
  })
})

describe('lock', () => {
  it('first, then locked for 28 days, then ready', () => {
    expect(checkStatus([], '2026-03-01')).toEqual({ kind: 'first' })
    const r = [res('s1', '2026-03-01', { pushup: 10 })]
    expect(checkStatus(r, '2026-03-01')).toEqual({ kind: 'locked', availableOn: '2026-03-29', daysLeft: 28 })
    expect(checkStatus(r, '2026-03-28')).toMatchObject({ kind: 'locked', daysLeft: 1 })
    expect(checkStatus(r, '2026-03-29')).toEqual({ kind: 'ready' })
  })
  it('prompts after a first workout, or when ready, never when locked or in an easy week', () => {
    expect(shouldPrompt({ kind: 'first' }, 0, false)).toBe(false)
    expect(shouldPrompt({ kind: 'first' }, 1, false)).toBe(true)
    expect(shouldPrompt({ kind: 'ready' }, 0, false)).toBe(true)
    expect(shouldPrompt({ kind: 'ready' }, 5, true)).toBe(false)
    expect(shouldPrompt({ kind: 'locked', availableOn: 'x', daysLeft: 3 }, 5, false)).toBe(false)
  })
})

describe('run', () => {
  it('goes warm-up, test, rest, test, cool-down', () => {
    let r = startRun(['pushup', 'situp'], 0)
    expect(r.phase).toBe('warmup')
    expect(warmupLeft(r, 0)).toBe(180)
    expect(warmupLeft(r, 60_000)).toBe(120)
    expect(warmupLeft(r, 999_000)).toBe(0)
    r = beginTests(r)
    r = logValue(r, 12, 1000)
    expect(r).toMatchObject({ phase: 'rest', values: [12], restStartedMs: 1000 })
    r = nextTest(r)
    expect(r).toMatchObject({ phase: 'test', index: 1 })
    r = logValue(r, 20, 2000)
    expect(r.phase).toBe('cooldown')
    expect(resultsOf(r).map((x) => x.value)).toEqual([12, 20])
  })
})

describe('progress', () => {
  const all = [res('s1', '2026-01-01', { pushup: 10 }), res('s2', '2026-01-29', { pushup: 15 })]
  it('finds the previous value and history', () => {
    expect(previousValue(all, 'pushup')).toBe(15)
    expect(previousValue(all, 'pushup', 's2')).toBe(10)
    expect(previousValue(all, 'pushup', 's1')).toBeNull()
    expect(historyOf(all, 'pushup')).toEqual([10, 15])
  })
  it('suggests a reachable target', () => {
    expect(targetFor(0)).toBe(1)
    expect(targetFor(3)).toBe(4)
    expect(targetFor(20)).toBe(23)
  })
})
