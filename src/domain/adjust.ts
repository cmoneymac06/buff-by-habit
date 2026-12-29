import { exerciseById, isWeighted } from './exercises'
import type { PrefsInput } from './generator'
import { bump, findHarder, type Suggestion } from './progression'
import type { Level, PlanDay, PlannedExercise, Session, SessionDetail, WeightUnit } from './types'
import { lastWeight, suggestWeight, weightStep } from './weights'

/**
 * Per-exercise adjustments: the user decides, exercise by exercise, whether
 * the next workout gets more reps, more weight, a harder version, or nothing.
 */
export type Choice = 'keep' | 'reps' | 'weight' | 'harder'

export interface AdjustContext {
  level: Level
  prefs: PrefsInput | undefined
  weightUnit: WeightUnit
  sessions: readonly Session[]
  details: readonly SessionDetail[]
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** The weight the next workout would start at: the plan's target or the last logged, whichever is higher. */
export function currentWeight(p: PlannedExercise, ctx: AdjustContext): number | null {
  const last = lastWeight(p.exerciseId, ctx.sessions, ctx.details)
  const lastW = last && last.unit === ctx.weightUnit ? last.weight : 0
  const planned = p.weight && (p.weightUnit ?? 'lb') === ctx.weightUnit ? p.weight : 0
  const w = Math.max(lastW, planned)
  return w > 0 ? w : null
}

/** Sets the weight the next workout starts at. Zero or less clears it. */
export function setPlannedWeight(p: PlannedExercise, weight: number, unit: WeightUnit): PlannedExercise {
  const { weight: _w, weightUnit: _u, ...rest } = p
  return weight > 0 && isWeighted(exerciseById(p.exerciseId)) ? { ...rest, weight, weightUnit: unit } : rest
}

/** The planned exercise after one adjustment. Returns it unchanged when the adjustment doesn't apply. */
export function adjustOne(day: PlanDay, p: PlannedExercise, action: Choice | 'lessReps', ctx: AdjustContext): PlannedExercise {
  const ex = exerciseById(p.exerciseId)
  if (!ex) return p
  switch (action) {
    case 'reps':
      return bump(p, ctx.level)
    case 'lessReps': {
      const step = ex.unit === 'seconds' ? 5 : 2
      return { ...p, reps: Math.max(1, p.reps - step) }
    }
    case 'weight': {
      const w = currentWeight(p, ctx)
      return isWeighted(ex) && w !== null ? { ...p, weight: w + weightStep(ctx.weightUnit), weightUnit: ctx.weightUnit } : p
    }
    case 'harder': {
      const c = findHarder(day, p, ctx.prefs)
      if (!c?.swapTo) return p
      const { weight: _w, weightUnit: _u, ...rest } = p
      return { ...rest, exerciseId: c.swapTo.id, sets: c.to.sets, reps: c.to.reps }
    }
    default:
      return p
  }
}

export interface AdjustRow {
  exerciseId: string
  name: string
  /** A weight can be set for it. */
  weighted: boolean
  /** What it is now, e.g. "3×8 · 95 lb". */
  now: string
  /** Which choices apply to this exercise. */
  can: Record<Choice, boolean>
  /** The app's pick, or keep when nothing is due. */
  suggested: Choice
  /** True when the app suggests changing it. */
  ready: boolean
  /** What the next workout would look like for each choice. */
  next: Record<Choice, string>
}

const sets = (p: PlannedExercise, unit: 'reps' | 'seconds') => `${p.sets}×${p.reps}${unit === 'seconds' ? ' sec' : ''}`

/** One row per exercise of the day, with what each choice would do and what the app suggests. */
export function adjustRows(day: PlanDay, sg: Suggestion | undefined, ctx: AdjustContext): AdjustRow[] {
  return day.exercises.flatMap((p) => {
    const ex = exerciseById(p.exerciseId)
    if (!ex) return []
    const w = currentWeight(p, ctx)
    const reps = adjustOne(day, p, 'reps', ctx)
    const weight = adjustOne(day, p, 'weight', ctx)
    const harder = adjustOne(day, p, 'harder', ctx)
    const can: AdjustRow['can'] = {
      keep: true,
      reps: reps.reps !== p.reps || reps.sets !== p.sets,
      weight: weight !== p,
      harder: harder !== p,
    }
    const change = sg?.changes.find((c) => c.exerciseId === p.exerciseId)
    const heavier = isWeighted(ex) && w !== null && !!suggestWeight(p.exerciseId, ctx.sessions, ctx.details)
    const suggested: Choice = change?.swapTo && can.harder ? 'harder' : heavier && can.weight ? 'weight' : change && can.reps ? 'reps' : 'keep'
    const wText = (n: number) => `${fmt(n)} ${ctx.weightUnit}`
    return [{
      exerciseId: p.exerciseId,
      name: ex.name,
      weighted: isWeighted(ex),
      now: `${sets(p, ex.unit)}${w !== null ? ` · ${wText(w)}` : ''}`,
      can,
      suggested,
      ready: suggested !== 'keep',
      next: {
        keep: '',
        reps: sets(reps, ex.unit),
        weight: weight.weight ? wText(weight.weight) : '',
        harder: harder !== p ? `${exerciseById(harder.exerciseId)?.name ?? ''} ${sets(harder, exerciseById(harder.exerciseId)?.unit ?? ex.unit)}` : '',
      },
    }]
  })
}

/** Applies one choice per exercise to a day. Exercises without a choice stay as they are. */
export function applyChoices(day: PlanDay, choices: Record<string, Choice>, ctx: AdjustContext): PlanDay {
  return { ...day, exercises: day.exercises.map((p) => adjustOne(day, p, choices[p.exerciseId] ?? 'keep', ctx)) }
}
