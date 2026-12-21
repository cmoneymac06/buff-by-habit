export type TierId = 'week' | 'month' | 'quarter' | 'year'

export interface TierConfig {
  id: TierId
  label: string
  /** Weeks in one window of this tier. */
  spanWeeks: number
  /** The tier run resets when this many misses land in the current window. */
  resetAtMisses: number
  /** Added to the XP multiplier while this tier's streak is active. */
  xpBonus: number
  /** One-off XP awarded each time this tier is completed. Not multiplied. */
  milestoneXp: number
}

/**
 * Tunable rules. Everything about "how forgiving is it" lives here.
 * A "miss" is one workout short of the weekly quota at the end of a week.
 */
export const DEFAULT_TIERS: readonly TierConfig[] = [
  { id: 'week', label: 'Week', spanWeeks: 1, resetAtMisses: 1, xpBonus: 0.2, milestoneXp: 100 },
  { id: 'month', label: 'Month', spanWeeks: 4, resetAtMisses: 3, xpBonus: 0.3, milestoneXp: 400 },
  { id: 'quarter', label: 'Quarter', spanWeeks: 13, resetAtMisses: 6, xpBonus: 0.5, milestoneXp: 1500 },
  { id: 'year', label: 'Year', spanWeeks: 52, resetAtMisses: 12, xpBonus: 1.0, milestoneXp: 6000 },
]

export const BASE_XP = 100
/** Multiplier for workout days beyond the weekly quota. */
export const EXTRA_DAY_MULTIPLIER = 1.25
/** Total time a timer may be paused before the clock resumes on its own. */
export const MAX_PAUSE_MS = 5 * 60 * 1000

/** Days between fitness checks. A check can't be started again before this. */
export const CHECK_INTERVAL_DAYS = 28
/** Rest between two max tests. */
export const CHECK_REST_SECONDS = 120

/** Shortest workout a goal may use. */
export const MIN_WORKOUT_MINUTES = 10
export const MAX_WORKOUT_MINUTES = 180
/** Length of the warm-up before a Benchmark Test. */
export const CHECK_WARMUP_SECONDS = 180
