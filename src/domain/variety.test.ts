import { describe, expect, it } from 'vitest'
import { buildRun, completeCurrent, wasTooLight } from './guided'
import { describeChange, applySuggestion, suggestProgression } from './progression'
import { applySwaps, easyDay, easyReps, easyWeekOffer, isEasyWeek, proposeSwaps, swapDue } from './variety'
import { easyWeight, lastWeight } from './weights'
import type { PlanDay, PlanVersion, Session, SessionDetail, VarietyEvent } from './types'

const D = 86_400_000
const t0 = Date.UTC(2026, 0, 5, 12) // Monday 2026-01-05
const iso = (ms: number) => new Date(ms).toISOString()
const key = (ms: number) => iso(ms).slice(0, 10)

const plan = (days: PlanDay[], createdMs = t0, extra: Partial<PlanVersion> = {}): PlanVersion => ({
  id: `p${createdMs}${extra.variety?.kind ?? ''}`, userId: 'u', deviceId: 'd', createdAt: iso(createdMs), days,
  basis: { minutes: 20, daysPerWeek: 4 }, source: 'generated', ...extra,
})
const day = (id: string, focus: PlanDay['focus'], exercises: PlanDay['exercises'], style: PlanDay['style'] = 'straight'): PlanDay => ({ id, focus, style, exercises })
const sess = (n: number, ms: number): Session => ({
  id: `s${n}`, userId: 'u', deviceId: 'd', createdAt: iso(ms), startedAt: iso(ms), endedAt: iso(ms + 1200_000), timezone: 'UTC',
  dateKey: key(ms), plannedSeconds: 1200, elapsedSeconds: 1200, completed: true,
})
const prefs = { equipment: [] as string[], level: 'intermediate' as const, limitations: [], favorites: [] as string[], avoid: [] as string[] }
const detail = (s: Session, exerciseId: string, extra: Partial<SessionDetail> = {}, reps = 10, sets = 2): SessionDetail => ({
  sessionId: s.id, userId: 'u', planVersionId: 'p', planDayId: 'd1', focus: 'push', tooLight: false,
  exercises: [{ exerciseId, name: exerciseId, sets, reps, unit: 'reps', status: 'done', setsDone: sets, bonusRound: 0 }], ...extra,
})

describe('easy week', () => {
  it('scales reps down and never below 1', () => {
    expect(easyReps(10)).toBe(7)
    expect(easyReps(1)).toBe(1)
    const d = easyDay(day('d1', 'push', [{ exerciseId: 'pushup', sets: 3, reps: 20 }]))
    expect(d.exercises[0]).toMatchObject({ sets: 3, reps: 14 })
  })
  it('weights go to about 60%, in whole steps, at least one step', () => {
    expect(easyWeight(50, 'lb')).toBe(30)
    expect(easyWeight(10, 'lb')).toBe(5)
    expect(easyWeight(20, 'kg')).toBe(12.5)
  })
  it('is offered after 5 trained weeks, not before, and only once per week', () => {
    const today = key(t0 + 7 * 7 * D) // 7 weeks later
    const few = [0, 1, 2, 3].map((w) => sess(w, t0 + w * 7 * D))
    expect(easyWeekOffer([plan([])], few, today)).toBe(false)
    const five = [0, 1, 2, 3, 4].map((w) => sess(w, t0 + w * 7 * D))
    expect(easyWeekOffer([plan([])], five, today)).toBe(true)
    const skipped = plan([], t0 + 7 * 7 * D, { source: 'varied', variety: { kind: 'easy_skipped', weekStart: today } as VarietyEvent })
    expect(easyWeekOffer([plan([]), skipped], five, today)).toBe(false)
  })
  it('counts again from the easy week, with fewer weeks needed after "not now"', () => {
    const wk = (n: number) => t0 + n * 7 * D
    const sessions = [0, 1, 2, 3, 4, 5, 6, 7].map((w) => sess(w, wk(w)))
    const easy = plan([], wk(5), { source: 'varied', variety: { kind: 'easy_week', weekStart: key(wk(5)) } })
    // weeks 6,7 trained since the easy week: not enough
    expect(easyWeekOffer([plan([]), easy], sessions, key(wk(8)))).toBe(false)
    const skip = plan([], wk(5), { source: 'varied', variety: { kind: 'easy_skipped', weekStart: key(wk(5)) } })
    expect(easyWeekOffer([plan([]), skip], sessions, key(wk(9)))).toBe(false) // weeks 6,7 only
    expect(easyWeekOffer([plan([]), skip], [...sessions, sess(9, wk(8))], key(wk(9)))).toBe(true) // 3 weeks since skip
  })
  it('is active only in the chosen week', () => {
    const e = plan([], t0, { source: 'varied', variety: { kind: 'easy_week', weekStart: '2026-01-05' } })
    expect(isEasyWeek([e], '2026-01-11')).toBe(true)
    expect(isEasyWeek([e], '2026-01-12')).toBe(false)
  })
  it('the run uses lighter reps and never adds bonus rounds, and is never "too light"', () => {
    const d = day('d1', 'push', [{ exerciseId: 'pushup', sets: 1, reps: 20 }])
    let run = buildRun(plan([d]), d, {}, true)
    expect(run.easy).toBe(true)
    expect(run.items[0].reps).toBe(14)
    run = completeCurrent(run, 0.2)
    expect(run.items).toHaveLength(1) // no bonus round
    expect(wasTooLight(run)).toBe(false)
    const normal = completeCurrent(buildRun(plan([d]), d), 0.2)
    expect(normal.items.length).toBeGreaterThan(1)
    expect(wasTooLight(normal)).toBe(true)
  })
  it('easy-week weights are not used as "last time" or for suggestions', () => {
    const a = sess(1, t0), b = sess(2, t0 + D)
    const withW = (s: Session, _w: number, easy: boolean): SessionDetail => detail(s, 'db_row', { easy }, 10, 2)
    const da = withW(a, 40, false); da.exercises[0].weight = 40; da.exercises[0].weightUnit = 'lb'
    const db = withW(b, 25, true); db.exercises[0].weight = 25; db.exercises[0].weightUnit = 'lb'
    expect(lastWeight('db_row', [a, b], [da, db])?.weight).toBe(40)
  })
})

describe('harder versions', () => {
  const sessions = [sess(1, t0), sess(2, t0 + D)]
  const mk = (id: string, reps: number) => day('d1', 'push', [{ exerciseId: id, sets: 3, reps }])
  const history = (d: PlanDay) => sessions.map((s) => detail(s, d.exercises[0].exerciseId, {}, d.exercises[0].reps, 3))

  it('suggests the harder version once the user reaches advanced starting reps', () => {
    const d = mk('incline_pushup', 18)
    const sg = suggestProgression(d, 'intermediate', sessions, history(d), prefs)!
    expect(sg.changes[0].swapTo?.id).toBe('pushup')
    expect(describeChange(sg.changes[0])).toBe('Incline pushups → Pushups')
    const next = applySuggestion(d, sg)
    expect(next.exercises[0]).toMatchObject({ exerciseId: 'pushup', sets: 3, reps: 12 })
  })
  it('adds reps instead while below that point', () => {
    const d = mk('incline_pushup', 10)
    const sg = suggestProgression(d, 'intermediate', sessions, history(d), prefs)!
    expect(sg.changes[0].swapTo).toBeUndefined()
    expect(sg.changes[0].to.reps).toBe(12)
  })
  it('does not swap in something the user can\'t do (no pullup bar) or already has in the day', () => {
    const d = mk('towel_row', 12)
    expect(suggestProgression(d, 'intermediate', sessions, history(d), prefs)!.changes[0].swapTo?.id).toBe('inverted_row')
    const withBar = day('d1', 'pull', [{ exerciseId: 'negative_pullup', sets: 3, reps: 6 }])
    const sg = suggestProgression(withBar, 'intermediate', sessions, history(withBar), { ...prefs, equipment: [] })
    expect(sg?.changes[0].swapTo).toBeUndefined()
    const dup = day('d1', 'push', [{ exerciseId: 'incline_pushup', sets: 3, reps: 18 }, { exerciseId: 'pushup', sets: 3, reps: 8 }])
    const sg2 = suggestProgression(dup, 'intermediate', sessions, history(dup), prefs)
    expect(sg2?.changes.find((c) => c.exerciseId === 'incline_pushup')?.swapTo).toBeUndefined()
  })
  it('lets a beginner step up one level', () => {
    const d = mk('incline_pushup', 18)
    const sg = suggestProgression(d, 'beginner', sessions, history(d), { ...prefs, level: 'beginner' })!
    expect(sg.changes[0].swapTo?.id).toBe('pushup')
  })
  it('ignores easy-week sessions', () => {
    const d = mk('incline_pushup', 10)
    const hist = history(d).map((x) => ({ ...x, easy: true }))
    expect(suggestProgression(d, 'intermediate', sessions, hist, prefs)).toBeNull()
  })
})

describe('swap-ins', () => {
  const push = day('d1', 'push', [{ exerciseId: 'pushup', sets: 3, reps: 12 }, { exerciseId: 'bench_dip', sets: 3, reps: 12 }])
  const legs = day('d2', 'legs', [{ exerciseId: 'squat', sets: 3, reps: 15 }])
  const p = plan([push, legs])

  it('is due after 4 weeks and 8 workouts', () => {
    const w = (n: number) => sess(n, t0 + n * 3 * D)
    const eight = [1, 2, 3, 4, 5, 6, 7, 8].map(w) // last at day 24
    expect(swapDue([p], eight, t0 + 20 * D)).toBe(false) // too early
    expect(swapDue([p], eight, t0 + 29 * D)).toBe(true)
    expect(swapDue([p], eight.slice(0, 5), t0 + 40 * D)).toBe(false) // not enough workouts
  })
  it('a swap choice, either way, restarts the clock', () => {
    const later = plan([push], t0 + 29 * D, { source: 'varied', variety: { kind: 'swap_skipped' } })
    const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => sess(n, t0 + (30 + n) * D))
    expect(swapDue([p, later], eight, t0 + 40 * D)).toBe(false)
    expect(swapDue([p, later], eight, t0 + 62 * D)).toBe(true)
  })
  it('proposes similar exercises of the same group, at most two per day, and applies them', () => {
    const offer = proposeSwaps(p, prefs, [], [], t0 + 30 * D)!
    for (const d of offer.days) expect(d.swaps.length).toBeLessThanOrEqual(2)
    const pushSwaps = offer.days.find((d) => d.dayId === 'd1')!.swaps
    expect(pushSwaps.length).toBe(2)
    for (const s of pushSwaps) {
      expect(s.to.exerciseId).not.toBe(s.from.exerciseId)
      expect(s.to.sets).toBe(s.from.sets)
    }
    expect(new Set(pushSwaps.map((s) => s.to.exerciseId)).size).toBe(2)
    const next = applySwaps(p.days, offer)
    expect(next.find((d) => d.id === 'd1')!.exercises.map((x) => x.exerciseId)).not.toEqual(['pushup', 'bench_dip'])
    expect(next.find((d) => d.id === 'd1')!.id).toBe('d1')
  })
  it('leaves favorites, own exercises and lifts with logged weight alone', () => {
    const lifts = day('d1', 'pull', [{ exerciseId: 'db_row', sets: 3, reps: 10 }, { exerciseId: 'inverted_row', sets: 3, reps: 10 }])
    const pl = plan([lifts])
    const s = sess(1, t0)
    const d = detail(s, 'db_row', {}, 10, 3); d.exercises[0].weight = 30; d.exercises[0].weightUnit = 'lb'
    const pf = { ...prefs, equipment: ['dumbbells'], favorites: ['inverted_row'] }
    expect(proposeSwaps(pl, pf, [s], [d], t0 + 30 * D)).toBeNull()
  })
  it('leaves alone an exercise that is ready for its harder version', () => {
    const d = day('d1', 'push', [{ exerciseId: 'incline_pushup', sets: 3, reps: 18 }, { exerciseId: 'bench_dip', sets: 3, reps: 12 }])
    const offer = proposeSwaps(plan([d]), prefs, [], [], t0 + 30 * D)!
    expect(offer.days[0].swaps.map((s) => s.from.exerciseId)).toEqual(['bench_dip'])
  })
  it('returns nothing when there is nothing to swap to', () => {
    const only = day('d1', 'core', [{ exerciseId: 'plank', sets: 3, reps: 30 }])
    // plank is seconds; other core seconds exercises: hollow_hold (difficulty 3, diff 2) -> not allowed
    expect(proposeSwaps(plan([only]), prefs, [], [], t0)).toBeNull()
  })
  it('skips a swap if the day changed since the offer', () => {
    const offer = proposeSwaps(p, prefs, [], [], t0 + 30 * D)!
    const edited = [{ ...push, exercises: [{ exerciseId: 'wall_pushup', sets: 2, reps: 10 }, push.exercises[1]] }, legs]
    const out = applySwaps(edited, offer)
    expect(out[0].exercises[0].exerciseId).toBe('wall_pushup')
  })
})
