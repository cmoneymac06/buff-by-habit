import { exerciseById, type Exercise } from './exercises'
import { eligibleExercises, generateDay, generatePlanDays, LEVEL_INDEX, rotationFor, type PrefsInput } from './generator'
import type { CustomExercise, DayFocus, Focus, PlanDay, PlanVersion, RecordMeta, SavedSplit } from './types'

/** Which basic focuses a day nominally trains. null = every focus (full / mixed). */
export function focusSources(focus: DayFocus): Focus[] | null {
  if (focus === 'upper') return ['push', 'pull']
  if (focus === 'lower') return ['legs', 'core']
  if (focus === 'full' || focus === 'mixed') return null
  return [focus]
}

const ALL: Focus[] = ['push', 'pull', 'legs', 'core']
const ALL_WITH_CARDIO: Focus[] = [...ALL, 'cardio']
const trains = (focus: DayFocus): Focus[] => focusSources(focus) ?? ALL

export interface BuiltInSplit {
  id: string
  name: string
  blurb: string
  /** The repeating cycle of days. Full body repeats once per training day. */
  cycle(daysPerWeek: number): DayFocus[]
  /** Training days per week this split suits best, for the one-line note. */
  suits: string
}

export const BUILT_IN_SPLITS: readonly BuiltInSplit[] = [
  {
    id: 'full_body', name: 'Full body',
    blurb: 'Every workout trains your whole body.',
    cycle: (d) => Array.from({ length: Math.max(1, d) }, () => 'full' as const),
    suits: '2-3 days a week',
  },
  {
    id: 'upper_lower', name: 'Upper / Lower',
    blurb: 'Alternate upper and lower body.',
    cycle: () => ['upper', 'lower'],
    suits: '4 days a week',
  },
  {
    id: 'ppl', name: 'Push / Pull / Legs',
    blurb: 'Pushing, pulling and legs each get their own day.',
    cycle: () => ['push', 'pull', 'legs'],
    suits: '3 or 6 days a week',
  },
  {
    id: 'ppl_core', name: 'Push / Legs / Pull / Core',
    blurb: 'Four focused days with a dedicated core day.',
    cycle: () => ['push', 'legs', 'pull', 'core'],
    suits: '4 days a week',
  },
  {
    id: 'rotation5', name: 'Five-day rotation',
    blurb: 'Push, legs, pull, core, then an all-round day with a bit of everything.',
    cycle: () => ['push', 'legs', 'pull', 'core', 'mixed'],
    suits: '5 or more days a week',
  },
]

export const builtInById = (id: string | undefined): BuiltInSplit | undefined => BUILT_IN_SPLITS.find((s) => s.id === id)

/** The split the app picks first, from days per week (same shape as before presets existed). */
export function recommendedSplit(daysPerWeek: number): BuiltInSplit {
  const cycle = rotationFor(daysPerWeek)
  return BUILT_IN_SPLITS.find((s) => JSON.stringify(s.cycle(daysPerWeek)) === JSON.stringify(cycle)) ?? BUILT_IN_SPLITS[0]
}

/** How many times a week each focus is trained by this cycle at this many days a week. */
export function timesPerWeek(cycle: readonly DayFocus[], daysPerWeek: number): Record<Focus, number> {
  const out: Record<Focus, number> = { push: 0, pull: 0, legs: 0, core: 0, cardio: 0 }
  if (cycle.length === 0) return out
  for (const f of cycle) for (const g of trains(f)) out[g] += daysPerWeek / cycle.length
  for (const g of ALL_WITH_CARDIO) out[g] = Math.round(out[g] * 2) / 2
  return out
}

/** "Push 2× · Pull 2× · Legs 2× · Core 1×" */
export function frequencyLine(cycle: readonly DayFocus[], daysPerWeek: number): string {
  const t = timesPerWeek(cycle, daysPerWeek)
  const label: Record<Focus, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', cardio: 'Cardio' }
  return ALL_WITH_CARDIO.filter((g) => g !== 'cardio' || t.cardio > 0).map((g) => `${label[g]} ${t[g]}×`).join(' · ')
}

/** True when this cycle trains pulling and the user has no bar, so the pull work is rows and similar. */
export function pullWithoutBar(cycle: readonly DayFocus[], equipment: readonly string[]): boolean {
  return !equipment.includes('pullup_bar') && cycle.some((f) => trains(f).includes('pull'))
}

export interface CoverageNote { text: string }

/** Plain-language gaps in a plan. Empty = nothing worth saying. */
export function coverageCheck(days: readonly PlanDay[]): CoverageNote[] {
  const notes: CoverageNote[] = []
  if (days.length === 0) return notes
  const sets: Record<Focus, number> = { push: 0, pull: 0, legs: 0, core: 0, cardio: 0 }
  for (const d of days) for (const p of d.exercises) {
    const ex = exerciseById(p.exerciseId)
    if (ex) sets[ex.focus] += p.sets
  }
  const names: Record<Focus, string> = { push: 'pushing', pull: 'pulling', legs: 'leg work', core: 'core', cardio: 'cardio' }
  for (const g of ALL) if (sets[g] === 0) notes.push({ text: `Nothing here trains ${names[g]}. Add an exercise or a day for it.` })
  if (sets.push > 0 && sets.pull > 0) {
    if (sets.pull < sets.push * 0.6) notes.push({ text: 'Pushing outweighs pulling. Add some pulling to keep your shoulders balanced.' })
    else if (sets.push < sets.pull * 0.6) notes.push({ text: 'Pulling outweighs pushing. Add some pushing to keep things balanced.' })
  }
  if (days.length > 1 && days[0].focus === days[days.length - 1].focus && days[0].focus !== 'full') {
    notes.push({ text: 'The last day and the first day train the same thing, so it repeats back to back when the rotation restarts.' })
  }
  return notes
}

/** The newest version of each saved split, without deleted ones, oldest split first. */
export function currentSavedSplits(records: readonly SavedSplit[]): SavedSplit[] {
  const latest = new Map<string, SavedSplit>()
  for (const r of records) {
    const cur = latest.get(r.splitId)
    if (!cur || r.createdAt.localeCompare(cur.createdAt) >= 0) latest.set(r.splitId, r)
  }
  return [...latest.values()].filter((r) => !r.deleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** The newest version of each custom exercise (deleted ones included, flagged). */
export function latestCustomExercises(records: readonly CustomExercise[]): CustomExercise[] {
  const latest = new Map<string, CustomExercise>()
  for (const r of records) {
    const cur = latest.get(r.exerciseId)
    if (!cur || r.createdAt.localeCompare(cur.createdAt) >= 0) latest.set(r.exerciseId, r)
  }
  return [...latest.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Snapshot of the current plan as a saved split (a new one, or a new version of `splitId`). */
export function savedSplitFromPlan(meta: RecordMeta, name: string, plan: PlanVersion, splitId: string = meta.id): SavedSplit {
  return {
    ...meta,
    splitId,
    name: name.trim() || 'My split',
    days: plan.days.map((d) => ({ focus: d.focus, style: d.style, exercises: d.exercises.map((p) => ({ ...p })) })),
  }
}

/**
 * Turns a saved split into plan days for these preferences. Keeps the user's
 * exercises where they're still possible with their equipment, and rebuilds
 * a day from its focus if none of them are.
 */
export function daysFromSaved(saved: SavedSplit, prefs: PrefsInput, minutes: number, newId: () => string = () => crypto.randomUUID()): PlanDay[] {
  const ok = new Set(eligibleExercises({ ...prefs, avoid: [], limitations: [], level: 'advanced' }).map((x) => x.id))
  return saved.days.map((d, i) => {
    const keep = d.exercises.filter((p) => ok.has(p.exerciseId))
    if (keep.length === 0) return generateDay(d.focus, prefs, minutes, i, newId)
    return { id: newId(), focus: d.focus, style: d.style, exercises: keep.map((p) => ({ ...p })) }
  })
}

/** Days for a built-in split. */
export function daysFromBuiltIn(split: BuiltInSplit, prefs: PrefsInput, minutes: number, daysPerWeek: number): PlanDay[] {
  return generatePlanDays({ prefs, minutes, daysPerWeek, focuses: split.cycle(daysPerWeek) })
}

/**
 * A few exercises worth adding to a day: ones the user can do, that train what the day
 * trains, and are not in it already. The user's own and favorite exercises come first,
 * then those closest to their level.
 */
export function suggestAdditions(sources: readonly Focus[] | null, prefs: PrefsInput, taken: readonly string[], count = 4): Exercise[] {
  const target = LEVEL_INDEX[prefs.level] + 1
  const rank = (x: Exercise) => (x.custom || prefs.favorites.includes(x.id) ? 0 : 100) + Math.abs(x.difficulty - target) * 10
  return eligibleExercises(prefs)
    .filter((x) => !taken.includes(x.id) && (!sources || sources.includes(x.focus)))
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
    .slice(0, count)
}
