import { allExercises, ALL_FOCUS, exerciseById, FOCUS_ORDER, type Exercise } from './exercises'
import type { DayFocus, Focus, Level, PlanDay, PlannedExercise, PlanPreferences, WorkoutStyle } from './types'

export const LEVEL_INDEX: Record<Level, 0 | 1 | 2> = { beginner: 0, intermediate: 1, advanced: 2 }
/** Most sets the generator and progression will schedule for one exercise. */
export const SET_CAP: Record<Level, number> = { beginner: 3, intermediate: 4, advanced: 5 }
/** Plans are sized to this share of the workout, leaving slack for the timer. */
export const PLAN_FILL = 0.8
export const REST_SECONDS = 45
export const TRANSITION_SECONDS = 15

export type PrefsInput = Pick<PlanPreferences, 'equipment' | 'level' | 'limitations' | 'favorites' | 'avoid' | 'style' | 'weightUnit'>

const workSeconds = (ex: Exercise, reps: number) => (ex.unit === 'seconds' ? reps : reps * ex.secPerRep)

/** Straight sets: all sets of one exercise, with rests between them. */
export function estimateSeconds(ex: Exercise, sets: number, reps: number): number {
  return Math.round(sets * workSeconds(ex, reps) + Math.max(0, sets - 1) * REST_SECONDS + TRANSITION_SECONDS)
}

/**
 * Time for a whole day. A circuit rests once per round instead of between
 * every set, so the same sets take less time.
 */
export function estimateDaySeconds(exercises: readonly PlannedExercise[], style: WorkoutStyle = 'straight'): number {
  const rows = exercises.flatMap((p) => {
    const ex = exerciseById(p.exerciseId)
    return ex ? [{ ex, p }] : []
  })
  if (style === 'straight') return rows.reduce((sum, { ex, p }) => sum + estimateSeconds(ex, p.sets, p.reps), 0)
  const rounds = Math.max(0, ...rows.map((r) => r.p.sets))
  let total = Math.max(0, rounds - 1) * REST_SECONDS
  for (let r = 1; r <= rounds; r++) {
    for (const { ex, p } of rows) if (p.sets >= r) total += workSeconds(ex, p.reps) + TRANSITION_SECONDS
  }
  return Math.round(total)
}

/** Exercises the user can do: equipment owned, not avoided, no stressed joint. */
export function eligibleExercises(prefs: PrefsInput, library: readonly Exercise[] = allExercises()): Exercise[] {
  const maxDifficulty = LEVEL_INDEX[prefs.level] + 1
  return library.filter(
    (x) =>
      x.equipment.every((q) => prefs.equipment.includes(q)) &&
      !prefs.avoid.includes(x.id) &&
      !x.stress.some((s) => prefs.limitations.includes(s)) &&
      x.difficulty <= maxDifficulty,
  )
}

/** Favorites (and exercises the user made) first, then the difficulty closest to the user's level. */
function rank(list: Exercise[], prefs: PrefsInput): Exercise[] {
  const target = LEVEL_INDEX[prefs.level] + 1
  const score = (x: Exercise) => (prefs.favorites.includes(x.id) || x.custom ? 100 : 0) - Math.abs(x.difficulty - target) * 10
  return [...list].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))
}

/** How many exercises fit a workout of this length. 20 min -> 3. */
export function exerciseCount(minutes: number): number {
  return Math.min(5, Math.max(2, Math.round(minutes / 6)))
}

/** The rotation of focus days. 4+ days/week rotates; 3 or fewer is full-body. */
export function rotationFor(daysPerWeek: number): DayFocus[] {
  if (daysPerWeek >= 5) return ['push', 'legs', 'pull', 'core', 'mixed']
  if (daysPerWeek === 4) return ['push', 'legs', 'pull', 'core']
  return Array.from({ length: Math.max(1, daysPerWeek) }, () => 'full' as const)
}

/** Picks sets so the day fills (but does not exceed) the time budget. */
export function fitSets(exs: readonly Exercise[], level: Level, minutes: number, style: WorkoutStyle = 'straight'): PlannedExercise[] {
  const li = LEVEL_INDEX[level]
  const budget = minutes * 60 * PLAN_FILL
  const cap = SET_CAP[level]
  const reps = exs.map((x) => x.baseReps[li])
  let sets = exs.map(() => 2)
  const total = () => estimateDaySeconds(exs.map((x, i) => ({ exerciseId: x.id, sets: sets[i], reps: reps[i] })), style)
  if (total() > budget) sets = sets.map(() => 1)
  for (let grew = true; grew; ) {
    grew = false
    for (let i = 0; i < exs.length; i++) {
      if (sets[i] >= cap) continue
      sets[i]++
      if (total() <= budget) grew = true
      else sets[i]--
    }
  }
  return exs.map((x, i) => ({ exerciseId: x.id, sets: sets[i], reps: reps[i] }))
}

export interface GenerateInput {
  prefs: PrefsInput
  minutes: number
  daysPerWeek: number
  /** The focus of each day in the rotation. Defaults to the recommended rotation for daysPerWeek. */
  focuses?: DayFocus[]
  newId?: () => string
}

/** Which basic focuses a day draws from, in the order exercises are picked. */
const DAY_SOURCES: Partial<Record<DayFocus, Focus[]>> = {
  upper: ['push', 'pull'],
  lower: ['legs', 'core'],
}

/** Builds one day. `variant` rotates the choice so repeated full-body days differ. */
export function generateDay(
  focus: DayFocus,
  prefs: PrefsInput,
  minutes: number,
  variant = 0,
  newId: () => string = () => crypto.randomUUID(),
): PlanDay {
  const pool = eligibleExercises(prefs)
  const ranked = Object.fromEntries(ALL_FOCUS.map((f) => [f, rank(pool.filter((x) => x.focus === f), prefs)])) as Record<Focus, Exercise[]>
  const n = exerciseCount(minutes)
  const style: WorkoutStyle = prefs.style ?? 'circuit'

  const onePerFocus = (start: number, count: number, offset: number): Exercise[] => {
    const out: Exercise[] = []
    for (let i = 0; i < FOCUS_ORDER.length && out.length < count; i++) {
      const list = ranked[FOCUS_ORDER[(start + i) % FOCUS_ORDER.length]]
      if (list.length) out.push(list[offset % list.length])
    }
    return out
  }
  // Round-robin over the sources (push, pull, push...), never repeating an exercise.
  const alternate = (sources: Focus[], count: number): Exercise[] => {
    const next = sources.map(() => 0)
    const out: Exercise[] = []
    for (let guard = 0; out.length < count && guard < count * sources.length; guard++) {
      const k = guard % sources.length
      const ex = ranked[sources[k]][next[k]]
      if (ex) { out.push(ex); next[k]++ }
    }
    return out
  }

  let picked: Exercise[]
  let finalFocus = focus
  if (focus === 'mixed') picked = onePerFocus(0, 4, 1)
  else if (focus === 'full') picked = onePerFocus(variant, n, 0)
  else if (DAY_SOURCES[focus]) picked = alternate(DAY_SOURCES[focus]!, n)
  else picked = ranked[focus as Focus].slice(0, n)

  if (picked.length === 0) {
    // Nothing eligible for this focus: fall back to a mixed day.
    picked = onePerFocus(0, 4, 0)
    finalFocus = 'mixed'
  }
  return { id: newId(), focus: finalFocus, style, exercises: fitSets(picked, prefs.level, minutes, style) }
}

export function generatePlanDays({ prefs, minutes, daysPerWeek, focuses, newId = () => crypto.randomUUID() }: GenerateInput): PlanDay[] {
  let fullIndex = 0
  return (focuses ?? rotationFor(daysPerWeek)).map((focus) => generateDay(focus, prefs, minutes, focus === 'full' ? fullIndex++ : 0, newId))
}
