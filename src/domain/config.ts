export type TierId = 'week' | 'month' | 'quarter' | 'year'

export interface TierConfig {
  id: TierId
  label: string
  /** Weeks in a row of hitting the weekly number that earn this achievement (again every this many). */
  spanWeeks: number
  /** One-off XP awarded each time this achievement is earned. Not multiplied. */
  milestoneXp: number
}

/** Achievements earned by a streak of clean weeks. They are never lost. */
export const DEFAULT_TIERS: readonly TierConfig[] = [
  { id: 'week', label: 'Week', spanWeeks: 1, milestoneXp: 100 },
  { id: 'month', label: 'Month', spanWeeks: 4, milestoneXp: 400 },
  { id: 'quarter', label: 'Quarter', spanWeeks: 13, milestoneXp: 1500 },
  { id: 'year', label: 'Year', spanWeeks: 52, milestoneXp: 6000 },
]

/** The streak multiplier: starts at x1.0, and a clean week adds a step, up to the cap. */
export const MULTIPLIER_STEP = 0.1
export const MULTIPLIER_MAX = 1.5
/** Steps lost when a week is missed and no shield is left. */
export const MULTIPLIER_DROP_STEPS = 2
/** Shields cover a missed week. A clean week earns one back. */
export const MAX_SHIELDS = 3
export const START_SHIELDS = 3

export const BASE_XP = 100
/** Multiplier for workout days beyond the weekly quota. */
export const EXTRA_DAY_MULTIPLIER = 1.25
/** Total time a timer may be paused before the clock resumes on its own. */
export const MAX_PAUSE_MS = 5 * 60 * 1000

/** Shortest workout a goal may use. */
export const MIN_WORKOUT_MINUTES = 10
export const MAX_WORKOUT_MINUTES = 180
