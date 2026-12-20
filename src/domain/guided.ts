import { estimateSeconds, PLAN_FILL, REST_SECONDS, TRANSITION_SECONDS } from './generator'
import { exerciseById } from './exercises'
import { easyDay } from './variety'
import type { ExerciseResult, GuidedItem, GuidedRun, PlanDay, PlanVersion, WeightUnit } from './types'

export const MAX_BONUS_ROUNDS = 5

function itemFor(day: PlanDay, i: number, bonusRound: number): GuidedItem | null {
  const p = day.exercises[i]
  const ex = exerciseById(p.exerciseId)
  if (!ex) return null
  return {
    key: `${bonusRound}:${i}:${p.exerciseId}`,
    exerciseId: p.exerciseId,
    name: ex.name,
    sets: p.sets,
    reps: p.reps,
    unit: ex.unit,
    estSeconds: estimateSeconds(ex, p.sets, p.reps),
    bonusRound,
    status: 'pending',
  }
}

/** One item per exercise per round: A, B, C, A, B, C... */
function circuitItems(day: PlanDay): GuidedItem[] {
  const rounds = Math.max(0, ...day.exercises.map((p) => p.sets))
  const out: GuidedItem[] = []
  for (let r = 1; r <= rounds; r++) {
    const inRound = day.exercises.map((p, i) => ({ p, i })).filter(({ p }) => p.sets >= r && exerciseById(p.exerciseId))
    inRound.forEach(({ p, i }, k) => {
      const ex = exerciseById(p.exerciseId)!
      const work = ex.unit === 'seconds' ? p.reps : p.reps * ex.secPerRep
      const restAfter = k === inRound.length - 1 && r < rounds ? REST_SECONDS : 0
      out.push({
        key: `0:r${r}:${i}:${p.exerciseId}`,
        exerciseId: p.exerciseId,
        name: ex.name,
        sets: p.sets,
        reps: p.reps,
        unit: ex.unit,
        round: r,
        rounds,
        estSeconds: Math.round(work + TRANSITION_SECONDS + restAfter),
        bonusRound: 0,
        status: 'pending',
      })
    })
  }
  return out
}

/** `startWeights` pre-fills weights (exercise id -> weight), e.g. from last time. */
export function buildRun(plan: PlanVersion, planDay: PlanDay, startWeights: Record<string, number> = {}, easy = false): GuidedRun {
  const day = easy ? easyDay(planDay) : planDay
  const built =
    day.style === 'circuit'
      ? circuitItems(day)
      : day.exercises.map((_, i) => itemFor(day, i, 0)).filter((x): x is GuidedItem => !!x)
  const items = built.map((x) => (startWeights[x.exerciseId] ? { ...x, weight: startWeights[x.exerciseId] } : x))
  return { planVersionId: plan.id, planDayId: day.id, focus: day.focus, items, ...(easy ? { easy: true } : {}) }
}

/** Index of the exercise to do now, or -1 when nothing is pending. */
export function currentIndex(run: GuidedRun): number {
  return run.items.findIndex((x) => x.status === 'pending')
}

export function bonusRoundsStarted(run: GuidedRun): number {
  return run.items.reduce((m, x) => Math.max(m, x.bonusRound), 0)
}

/** The weight most recently chosen for an exercise in this run. */
function lastWeightIn(run: GuidedRun, exerciseId: string): number | undefined {
  for (let i = run.items.length - 1; i >= 0; i--) {
    const x = run.items[i]
    if (x.exerciseId === exerciseId && x.weight !== undefined) return x.weight
  }
  return undefined
}

/** Sets the weight for the current exercise and the rounds still to come. */
export function setWeight(run: GuidedRun, weight: number | undefined): GuidedRun {
  const i = currentIndex(run)
  if (i === -1) return run
  const id = run.items[i].exerciseId
  const items = run.items.map((x, idx) => (idx >= i && x.exerciseId === id && x.status === 'pending' ? { ...x, weight } : x))
  return { ...run, items }
}

/** When the whole plan is handled early, start another lap as a bonus round. */
function ensureBonus(run: GuidedRun): GuidedRun {
  if (currentIndex(run) !== -1 || run.easy) return run
  const round = bonusRoundsStarted(run) + 1
  if (round > MAX_BONUS_ROUNDS) return run
  // A straight-sets bonus round repeats the plan; a circuit bonus round is one extra round.
  const circuit = run.items.some((x) => x.round !== undefined)
  const base = run.items.filter((x) => x.bonusRound === 0 && (!circuit || x.round === 1))
  const lap = base.map((x, i) => ({
    ...x,
    weight: lastWeightIn(run, x.exerciseId),
    key: `${round}:${i}:${x.exerciseId}`,
    bonusRound: round,
    status: 'pending' as const,
    round: undefined,
    rounds: undefined,
    sets: circuit ? 1 : x.sets,
  }))
  return { ...run, items: [...run.items, ...lap] }
}

function mark(run: GuidedRun, status: 'done' | 'skipped', timeFraction: number): GuidedRun {
  const i = currentIndex(run)
  if (i === -1) return run
  const items = run.items.map((x, idx) => (idx === i ? { ...x, status } : x))
  let next: GuidedRun = { ...run, items }
  const baseHandled = items.filter((x) => x.bonusRound === 0).every((x) => x.status !== 'pending')
  if (baseHandled && next.planFinishedAt === undefined) next = { ...next, planFinishedAt: timeFraction }
  return ensureBonus(next)
}

/** `timeFraction` = share of the timer elapsed now (0..1). */
export const completeCurrent = (run: GuidedRun, timeFraction: number) => mark(run, 'done', timeFraction)
export const skipCurrent = (run: GuidedRun, timeFraction: number) => mark(run, 'skipped', timeFraction)

export type Pace = 'ahead' | 'on' | 'behind'

export interface RunProgress {
  /** Share of the plan's estimated work that is done or skipped (0..1). */
  handled: number
  done: number
  total: number
  planFinished: boolean
  bonusRound: number
  pace: Pace | null
}

/**
 * Compares plan progress to elapsed time. The plan is sized to PLAN_FILL of
 * the workout, so being "on pace" means finishing at about that point.
 */
export function progressOf(run: GuidedRun, timeFraction: number): RunProgress {
  const base = run.items.filter((x) => x.bonusRound === 0)
  const weight = (xs: GuidedItem[]) => xs.reduce((s, x) => s + x.estSeconds, 0)
  const total = weight(base) || 1
  const handled = weight(base.filter((x) => x.status !== 'pending')) / total
  const planFinished = base.every((x) => x.status !== 'pending')
  const expected = Math.min(1, timeFraction / PLAN_FILL)
  const delta = handled - expected
  return {
    handled,
    done: base.filter((x) => x.status === 'done').length,
    total: base.length,
    planFinished,
    bonusRound: Math.max(0, ...run.items.filter((x) => x.status === 'pending').map((x) => x.bonusRound)),
    pace: planFinished ? null : delta > 0.1 ? 'ahead' : delta < -0.1 ? 'behind' : 'on',
  }
}

/**
 * Results to store, one per exercise. Unfinished plan work counts as skipped;
 * unfinished bonus items are dropped. In a circuit an exercise is `done` only
 * if all of its rounds were.
 */
export function resultsOf(run: GuidedRun, unit: WeightUnit = 'lb'): ExerciseResult[] {
  const withWeight = (weights: (number | undefined)[]) => {
    const w = Math.max(0, ...weights.filter((n): n is number => n !== undefined && n > 0))
    return w > 0 ? { weight: w, weightUnit: unit } : {}
  }
  const base = run.items.filter((x) => x.bonusRound === 0)
  const out: ExerciseResult[] = []
  const order: string[] = []
  const groups = new Map<string, GuidedItem[]>()
  for (const x of base) {
    const k = x.round !== undefined ? x.exerciseId : x.key
    if (!groups.has(k)) { groups.set(k, []); order.push(k) }
    groups.get(k)!.push(x)
  }
  for (const k of order) {
    const items = groups.get(k)!
    const first = items[0]
    const setsDone = first.round !== undefined ? items.filter((x) => x.status === 'done').length : first.status === 'done' ? first.sets : 0
    out.push({ exerciseId: first.exerciseId, name: first.name, sets: first.sets, reps: first.reps, unit: first.unit, status: setsDone === first.sets ? 'done' : 'skipped', setsDone, bonusRound: 0, ...withWeight(items.filter((x) => x.status === 'done').map((x) => x.weight)) })
  }
  for (const x of run.items.filter((y) => y.bonusRound > 0 && y.status === 'done')) {
    out.push({ exerciseId: x.exerciseId, name: x.name, sets: x.sets, reps: x.reps, unit: x.unit, status: 'done', setsDone: x.sets, bonusRound: x.bonusRound, ...withWeight([x.weight]) })
  }
  return out
}

/** Fraction of the timer that must remain for a finished plan to count as "too light". */
export const TOO_LIGHT_BEFORE = 0.9

/** The whole plan was done (nothing skipped) with real time to spare. */
export function wasTooLight(run: GuidedRun): boolean {
  const base = run.items.filter((x) => x.bonusRound === 0)
  return (
    !run.easy &&
    run.planFinishedAt !== undefined &&
    run.planFinishedAt < TOO_LIGHT_BEFORE &&
    base.every((x) => x.status === 'done')
  )
}
