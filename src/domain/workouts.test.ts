import { describe, expect, it } from 'vitest'
import { eligibleExercises, estimateDaySeconds, exerciseCount, generatePlanDays, rotationFor, type PrefsInput } from './generator'
import { LIBRARY, exerciseById } from './exercises'
import { buildRun, completeCurrent, currentIndex, progressOf, resultsOf, skipCurrent, wasTooLight } from './guided'
import { nextPlanDay } from './plan'
import { applySuggestion, bump, suggestProgression } from './progression'
import type { PlanDay, PlanVersion, Session, SessionDetail } from './types'

let seq = 0
const newId = () => `id${seq++}`
const prefs = (over: Partial<PrefsInput> = {}): PrefsInput => ({ equipment: [], level: 'intermediate', limitations: [], favorites: [], avoid: [], ...over })
const gen = (p: PrefsInput, minutes = 20, days = 5) => generatePlanDays({ prefs: p, minutes, daysPerWeek: days, newId })

describe('library', () => {
  it('has unique ids', () => {
    expect(new Set(LIBRARY.map((x) => x.id)).size).toBe(LIBRARY.length)
  })
  it('has a no-equipment, no-joint-stress option for push, legs and core', () => {
    // Pull has none (every pulling move loads shoulders or back); the generator
    // falls back to a mixed day in that case, which is tested below.
    for (const f of ['push', 'legs', 'core'] as const) {
      expect(LIBRARY.some((x) => x.focus === f && x.equipment.length === 0 && x.stress.length === 0 && x.difficulty === 1)).toBe(true)
    }
  })
})

describe('eligibility', () => {
  it('requires the equipment', () => {
    expect(eligibleExercises(prefs()).some((x) => x.id === 'pullup')).toBe(false)
    expect(eligibleExercises(prefs({ equipment: ['pullup_bar'], level: 'advanced' })).some((x) => x.id === 'pullup')).toBe(true)
  })
  it('respects limitations, avoid list and level', () => {
    const ids = eligibleExercises(prefs({ limitations: ['knees', 'wrists'], avoid: ['crunch'], level: 'beginner' })).map((x) => x.id)
    expect(ids).not.toContain('squat')
    expect(ids).not.toContain('pushup')
    expect(ids).not.toContain('crunch')
    expect(ids).not.toContain('diamond_pushup')
    expect(ids).toContain('glute_bridge')
  })
})

describe('rotation', () => {
  it('rotates focus for 4+ days and uses full-body for 3 or fewer', () => {
    expect(rotationFor(5)).toEqual(['push', 'legs', 'pull', 'core', 'mixed'])
    expect(rotationFor(6)).toHaveLength(5)
    expect(rotationFor(4)).toEqual(['push', 'legs', 'pull', 'core'])
    expect(rotationFor(3)).toEqual(['full', 'full', 'full'])
    expect(rotationFor(1)).toEqual(['full'])
  })
})

describe('generator', () => {
  it('builds a 5-day rotation that fits within the workout time', () => {
    const p = prefs({ equipment: ['pullup_bar'] })
    const days = gen(p)
    expect(days.map((d) => d.focus)).toEqual(['push', 'legs', 'pull', 'core', 'mixed'])
    for (const d of days) {
      expect(d.exercises.length).toBeGreaterThanOrEqual(2)
      expect(estimateDaySeconds(d.exercises, d.style)).toBeLessThanOrEqual(20 * 60 * 0.8)
      expect(estimateDaySeconds(d.exercises, d.style)).toBeGreaterThan(20 * 60 * 0.4)
    }
    expect(exerciseCount(20)).toBe(3)
  })

  it('stays within a single focus and respects the pullup bar', () => {
    const days = gen(prefs({ equipment: ['pullup_bar'], level: 'advanced' }))
    const pull = days.find((d) => d.focus === 'pull')!
    expect(pull.exercises.every((e) => exerciseById(e.exerciseId)!.focus === 'pull')).toBe(true)
    expect(pull.exercises.map((e) => e.exerciseId)).toContain('pullup')
  })

  it('prefers favorites', () => {
    const days = gen(prefs({ favorites: ['diamond_pushup'], level: 'advanced' }))
    expect(days[0].exercises[0].exerciseId).toBe('diamond_pushup')
  })

  it('scales sets and reps with level', () => {
    const beg = gen(prefs({ level: 'beginner' }))[1].exercises[0]
    const adv = gen(prefs({ level: 'advanced' }))[1].exercises[0]
    expect(adv.reps).toBeGreaterThanOrEqual(beg.reps)
  })

  it('always produces a usable plan, even with every limitation and no equipment', () => {
    const days = gen(prefs({ limitations: ['knees', 'wrists', 'shoulders', 'back'], level: 'beginner' }))
    expect(days).toHaveLength(5)
    for (const d of days) expect(d.exercises.length).toBeGreaterThan(0)
    // No pulling move is possible, so the pull day became a mixed day.
    expect(days[2].focus).toBe('mixed')
  })

  it('makes varied full-body days for 3 days/week', () => {
    const days = gen(prefs(), 20, 3)
    expect(days.every((d) => d.focus === 'full')).toBe(true)
    const sigs = new Set(days.map((d) => d.exercises.map((e) => e.exerciseId).join()))
    expect(sigs.size).toBe(3)
  })

  it('uses fewer exercises for short workouts and more for long ones', () => {
    expect(gen(prefs(), 10)[0].exercises.length).toBeLessThanOrEqual(gen(prefs(), 40)[0].exercises.length)
  })
})

const plan = (days: PlanDay[]): PlanVersion => ({ id: 'p1', userId: 'u', deviceId: 'd', createdAt: '2026-01-01T00:00:00Z', days, basis: { minutes: 20, daysPerWeek: 5 }, source: 'generated' })
const day = (id = 'day1'): PlanDay => ({ id, focus: 'push', exercises: [{ exerciseId: 'pushup', sets: 3, reps: 12 }, { exerciseId: 'bench_dip', sets: 2, reps: 10 }] })

describe('guided run', () => {
  it('walks the exercises one at a time', () => {
    let run = buildRun(plan([day()]), day())
    expect(run.items).toHaveLength(2)
    expect(currentIndex(run)).toBe(0)
    run = completeCurrent(run, 0.2)
    expect(currentIndex(run)).toBe(1)
    expect(progressOf(run, 0.2).handled).toBeGreaterThan(0)
  })

  it('starts a bonus round when the plan is finished early, and says it was too light', () => {
    let run = buildRun(plan([day()]), day())
    run = completeCurrent(completeCurrent(run, 0.3), 0.5)
    expect(run.items).toHaveLength(4)
    expect(currentIndex(run)).toBe(2)
    expect(run.items[2].bonusRound).toBe(1)
    expect(progressOf(run, 0.5).planFinished).toBe(true)
    expect(wasTooLight(run)).toBe(true)
  })

  it('does not call it too light when finishing at the buzzer or with skips', () => {
    let late = buildRun(plan([day()]), day())
    late = completeCurrent(completeCurrent(late, 0.95), 0.97)
    expect(wasTooLight(late)).toBe(false)
    let skipped = buildRun(plan([day()]), day())
    skipped = completeCurrent(skipCurrent(skipped, 0.2), 0.4)
    expect(wasTooLight(skipped)).toBe(false)
  })

  it('reports pace against elapsed time', () => {
    const run = buildRun(plan([day()]), day())
    expect(progressOf(run, 0.5).pace).toBe('behind')
    expect(progressOf(run, 0).pace).toBe('on')
    const ahead = completeCurrent(run, 0.1)
    expect(progressOf(ahead, 0.1).pace).toBe('ahead')
  })

  it('records unfinished plan items as skipped and drops unfinished bonus items', () => {
    let run = buildRun(plan([day()]), day())
    run = completeCurrent(run, 0.3)
    expect(resultsOf(run).map((r) => r.status)).toEqual(['done', 'skipped'])
    run = completeCurrent(run, 0.4) // plan done -> bonus round queued
    run = completeCurrent(run, 0.5) // one bonus item done
    const r = resultsOf(run)
    expect(r).toHaveLength(3)
    expect(r[2].bonusRound).toBe(1)
  })
})

const session = (id: string, at: string): Session => ({ id, userId: 'u', deviceId: 'd', createdAt: at, startedAt: at, endedAt: at, timezone: 'UTC', dateKey: at.slice(0, 10), plannedSeconds: 1200, elapsedSeconds: 1200, completed: true })
const detail = (sessionId: string, d: PlanDay, over: Partial<SessionDetail> = {}): SessionDetail => ({
  sessionId, userId: 'u', planVersionId: 'p1', planDayId: d.id, focus: d.focus, tooLight: false,
  exercises: d.exercises.map((p) => ({ exerciseId: p.exerciseId, name: p.exerciseId, sets: p.sets, reps: p.reps, unit: 'reps', status: 'done', bonusRound: 0 })), ...over,
})

describe('next up queue', () => {
  const days = [day('a'), day('b'), day('c')]
  it('starts at the first day, then follows the last completed day', () => {
    expect(nextPlanDay(plan(days), [], [])!.id).toBe('a')
    const s1 = session('s1', '2026-01-05T10:00:00Z')
    expect(nextPlanDay(plan(days), [s1], [detail('s1', days[0])])!.id).toBe('b')
    const s2 = session('s2', '2026-01-06T10:00:00Z')
    expect(nextPlanDay(plan(days), [s1, s2], [detail('s1', days[0]), detail('s2', days[2])])!.id).toBe('a')
  })
  it('ignores partial sessions and sessions with no plan day', () => {
    const partial = { ...session('s1', '2026-01-05T10:00:00Z'), completed: false }
    expect(nextPlanDay(plan(days), [partial], [detail('s1', days[0])])!.id).toBe('a')
  })
  it('does not skip a focus when workout days are swapped (weekday is irrelevant)', () => {
    const s1 = session('s1', '2026-01-10T10:00:00Z') // a Saturday
    expect(nextPlanDay(plan(days), [s1], [detail('s1', days[0])])!.id).toBe('b')
  })
  it('restarts if the plan was regenerated and the old day no longer exists', () => {
    const s1 = session('s1', '2026-01-05T10:00:00Z')
    expect(nextPlanDay(plan([day('x'), day('y')]), [s1], [detail('s1', days[0])])!.id).toBe('x')
  })
})

describe('progression', () => {
  const d = day('a')
  it('bumps reps, then adds a set at the cap', () => {
    expect(bump({ exerciseId: 'pushup', sets: 3, reps: 12 }, 'intermediate')).toEqual({ exerciseId: 'pushup', sets: 3, reps: 14 })
    expect(bump({ exerciseId: 'pushup', sets: 3, reps: 40 }, 'intermediate')).toEqual({ exerciseId: 'pushup', sets: 4, reps: 12 })
    expect(bump({ exerciseId: 'pushup', sets: 4, reps: 40 }, 'intermediate')).toEqual({ exerciseId: 'pushup', sets: 4, reps: 40 })
    expect(bump({ exerciseId: 'plank', sets: 2, reps: 30 }, 'intermediate').reps).toBe(35)
  })
  it('suggests immediately after a too-light session', () => {
    const s = suggestProgression(d, 'intermediate', [session('s1', '2026-01-05T10:00:00Z')], [detail('s1', d, { tooLight: true })])
    expect(s!.reason).toBe('tooLight')
    expect(s!.changes[0].to.reps).toBe(14)
  })
  it('suggests after two fully completed sessions, but not after one', () => {
    const s1 = session('s1', '2026-01-05T10:00:00Z'), s2 = session('s2', '2026-01-07T10:00:00Z')
    expect(suggestProgression(d, 'intermediate', [s1], [detail('s1', d)])).toBeNull()
    expect(suggestProgression(d, 'intermediate', [s1, s2], [detail('s1', d), detail('s2', d)])!.reason).toBe('consistent')
  })
  it('does not suggest when something was skipped', () => {
    const s1 = session('s1', '2026-01-05T10:00:00Z'), s2 = session('s2', '2026-01-07T10:00:00Z')
    const skipped = detail('s2', d); skipped.exercises[1].status = 'skipped'
    expect(suggestProgression(d, 'intermediate', [s1, s2], [detail('s1', d), skipped])).toBeNull()
  })
  it('resets history once targets change, so it does not repeat itself', () => {
    const s = suggestProgression(d, 'intermediate', [session('s1', '2026-01-05T10:00:00Z')], [detail('s1', d, { tooLight: true })])!
    const harder = applySuggestion(d, s)
    expect(harder.exercises[0].reps).toBe(14)
    expect(suggestProgression(harder, 'intermediate', [session('s1', '2026-01-05T10:00:00Z')], [detail('s1', d, { tooLight: true })])).toBeNull()
  })
})

describe('circuit style', () => {
  const circuitDay = (): PlanDay => ({
    id: 'c1', focus: 'push', style: 'circuit',
    exercises: [
      { exerciseId: 'pushup', sets: 3, reps: 12 },
      { exerciseId: 'bench_dip', sets: 3, reps: 10 },
      { exerciseId: 'incline_pushup', sets: 2, reps: 10 },
    ],
  })

  it('rotates through the exercises each round', () => {
    const run = buildRun(plan([circuitDay()]), circuitDay())
    expect(run.items.map((x) => `${x.round}:${x.exerciseId}`)).toEqual([
      '1:pushup', '1:bench_dip', '1:incline_pushup',
      '2:pushup', '2:bench_dip', '2:incline_pushup',
      '3:pushup', '3:bench_dip',
    ])
    expect(run.items[0].rounds).toBe(3)
  })

  it('keeps straight sets as one item per exercise', () => {
    const d = { ...circuitDay(), style: 'straight' as const }
    expect(buildRun(plan([d]), d).items).toHaveLength(3)
    const old = { ...circuitDay(), style: undefined }
    expect(buildRun(plan([old]), old).items).toHaveLength(3)
  })

  it('records sets done per exercise and marks it done only if every round was', () => {
    let run = buildRun(plan([circuitDay()]), circuitDay())
    for (let i = 0; i < 8; i++) run = completeCurrent(run, 0.3)
    expect(resultsOf(run).filter((r) => r.bonusRound === 0).map((r) => [r.exerciseId, r.setsDone, r.status])).toEqual([
      ['pushup', 3, 'done'], ['bench_dip', 3, 'done'], ['incline_pushup', 2, 'done'],
    ])

    let partial = buildRun(plan([circuitDay()]), circuitDay())
    partial = skipCurrent(completeCurrent(partial, 0.1), 0.1) // pushup round 1 done, dips round 1 skipped
    const r = resultsOf(partial).filter((x) => x.bonusRound === 0)
    expect(r[0]).toMatchObject({ exerciseId: 'pushup', setsDone: 1, status: 'skipped' })
    expect(r).toHaveLength(3)
  })

  it('makes a circuit bonus round a single extra round', () => {
    let run = buildRun(plan([circuitDay()]), circuitDay())
    for (let i = 0; i < 8; i++) run = completeCurrent(run, 0.4)
    const bonus = run.items.filter((x) => x.bonusRound === 1)
    expect(bonus).toHaveLength(3)
    expect(bonus.every((x) => x.sets === 1)).toBe(true)
    expect(wasTooLight(run)).toBe(true)
  })

  it('a circuit takes less time than the same sets as straight sets', () => {
    const exs = circuitDay().exercises
    expect(estimateDaySeconds(exs, 'circuit')).toBeLessThan(estimateDaySeconds(exs, 'straight'))
  })

  it('generates circuits by default, with at least as many sets in the same time', () => {
    const circ = gen(prefs({ level: 'advanced' }))[0]
    const straight = gen(prefs({ level: 'advanced', style: 'straight' }))[0]
    expect(circ.style).toBe('circuit')
    expect(straight.style).toBe('straight')
    const totalSets = (d: PlanDay) => d.exercises.reduce((s, e) => s + e.sets, 0)
    expect(totalSets(circ)).toBeGreaterThanOrEqual(totalSets(straight))
    expect(estimateDaySeconds(circ.exercises, 'circuit')).toBeLessThanOrEqual(20 * 60 * 0.8)
  })

  it('still progresses from circuit sessions', () => {
    const d = circuitDay()
    let run = buildRun(plan([d]), d)
    for (let i = 0; i < 8; i++) run = completeCurrent(run, 0.3)
    run = completeCurrent(run, 0.3)
    const det = detail('s1', d, { tooLight: wasTooLight(run), exercises: resultsOf(run) })
    const sg = suggestProgression(d, 'intermediate', [session('s1', '2026-01-05T10:00:00Z')], [det])
    expect(sg?.reason).toBe('tooLight')
  })
})
