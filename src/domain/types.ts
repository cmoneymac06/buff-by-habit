/**
 * Core data model.
 *
 * Sync-readiness rules (do not break these as the app grows):
 *  - Every record has a UUID `id`, a `userId`, a `deviceId` and `createdAt`.
 *  - Sessions are immutable events. Streaks, XP and levels are always DERIVED
 *    from sessions + goal history, never stored as counters.
 *  - Goals are versioned with an effective date; history is never rewritten.
 *  - Calendar days are stored as `DateKey` strings computed in the user's
 *    timezone at the time of the event, so the engine needs no timezone math.
 *  - Private detail (exercises) lives apart from the shareable summary
 *    (the session itself), so a future journey can share only the summary.
 */

/** Local calendar day as `YYYY-MM-DD`. */
export type DateKey = string

/** Monday = 0 ... Sunday = 6 (weeks are calendar weeks, Mon–Sun). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface RecordMeta {
  id: string
  userId: string
  deviceId: string
  /** ISO-8601 UTC instant. */
  createdAt: string
}

export interface Profile {
  userId: string
  deviceId: string
  timezone: string
  createdAt: string
}

/** One version of the user's goal. Later versions supersede earlier ones. */
export interface GoalVersion extends RecordMeta {
  /** First day this goal applies to. */
  effectiveFrom: DateKey
  /** Planned workout weekdays. Weekly quota = its length. */
  plannedWeekdays: Weekday[]
  minutesPerWorkout: number
}

/** Shareable summary of one workout attempt. Immutable once written. */
export interface Session extends RecordMeta {
  startedAt: string
  endedAt: string
  timezone: string
  /** Local day the session started on (in `timezone`). */
  dateKey: DateKey
  plannedSeconds: number
  elapsedSeconds: number
  /** True only if the full planned time was run. Only these count. */
  completed: boolean
}

export type Focus = 'push' | 'legs' | 'pull' | 'core'
/** `mixed` = one of each focus; `full` = full-body variant. */
export type DayFocus = Focus | 'mixed' | 'full' | 'upper' | 'lower'
/** Built-in ids (see exercises.ts) or the id of a piece of equipment the user added. */
export type Equipment = string
export type Limitation = 'knees' | 'wrists' | 'shoulders' | 'back' | 'neck'
export type Level = 'beginner' | 'intermediate' | 'advanced'
/** circuit: one set of each exercise per round. straight: all sets of one exercise, then the next. */
export type WorkoutStyle = 'circuit' | 'straight'
export type WeightUnit = 'lb' | 'kg'

/** What the user has and can do. Versioned: the latest record wins. */
export interface PlanPreferences extends RecordMeta {
  equipment: Equipment[]
  level: Level
  limitations: Limitation[]
  favorites: string[]
  avoid: string[]
  /** Missing on older records: treated as circuit when building a plan. */
  style?: WorkoutStyle
  /** Unit for weights entered during workouts. Missing = lb. */
  weightUnit?: WeightUnit
}

export interface PlannedExercise {
  exerciseId: string
  sets: number
  /** Reps, or seconds for hold exercises. */
  reps: number
  /** Weight to start at next time, set when the user chooses "more weight". Never below what they last logged. */
  weight?: number
  weightUnit?: WeightUnit
}

export interface PlanDay {
  /** Stable across edits, so rotation position and history survive them. */
  id: string
  focus: DayFocus
  /** Missing on older plans: treated as straight sets. */
  style?: WorkoutStyle
  exercises: PlannedExercise[]
}

/**
 * A choice about variety, kept in plan history so it is never lost or counted twice.
 * `swap` and `easy_week` change what happens; the `_skipped` ones only record "not now".
 */
export type VarietyEvent =
  | { kind: 'swap' }
  | { kind: 'swap_skipped' }
  | { kind: 'easy_week'; weekStart: DateKey }
  | { kind: 'easy_skipped'; weekStart: DateKey }

/** The workout plan: an ordered rotation (queue) of days. Versioned. */
export interface PlanVersion extends RecordMeta {
  days: PlanDay[]
  basis: { minutes: number; daysPerWeek: number }
  source: 'generated' | 'edited' | 'progressed' | 'varied'
  /** Set when this version records a variety choice (see variety.ts). */
  variety?: VarietyEvent
  /** Which split this plan came from (a built-in id or a saved split's splitId). Missing on older plans. */
  splitId?: string
  splitName?: string
}

/**
 * A split the user saved and named. Versioned like everything else: `splitId`
 * is the stable identity, the latest record per splitId wins, and a record
 * with `deleted` set removes it from the list.
 */
export interface SavedSplit extends RecordMeta {
  splitId: string
  name: string
  days: Array<{ focus: DayFocus; style?: WorkoutStyle; exercises: PlannedExercise[] }>
  deleted?: boolean
}

/**
 * An exercise the user created. Versioned like saved splits: `exerciseId` is
 * the stable identity, the latest record per exerciseId wins, and `deleted`
 * hides it from new plans while old plans and history can still name it.
 */
export interface CustomExercise extends RecordMeta {
  exerciseId: string
  name: string
  focus: Focus
  /** All of these must be owned. Empty = bodyweight. */
  equipment: Equipment[]
  /** Names for equipment the user added, keyed by equipment id. */
  equipmentLabels?: Record<string, string>
  unit: 'reps' | 'seconds'
  /** A weight can be logged for it. */
  weighted: boolean
  deleted?: boolean
}

export interface ExerciseResult {
  exerciseId: string
  name: string
  sets: number
  reps: number
  unit: 'reps' | 'seconds'
  /** `done` only when every planned set was completed. */
  status: 'done' | 'skipped'
  /** Sets actually completed. Missing on older records. */
  setsDone?: number
  /** 0 = part of the plan, 1+ = bonus round. */
  bonusRound: number
  /** Weight used per dumbbell/implement, if the user entered one. */
  weight?: number
  weightUnit?: WeightUnit
}

/** Private workout detail, kept separate from the Session summary. */
export interface SessionDetail {
  sessionId: string
  userId: string
  planVersionId: string | null
  planDayId: string | null
  focus: DayFocus | null
  exercises: ExerciseResult[]
  /** The whole plan was finished with time to spare (bonus rounds ran). */
  tooLight: boolean
  /** Done during an easy week. Ignored for progression and weight suggestions. */
  easy?: boolean
}

export interface GuidedItem {
  key: string
  exerciseId: string
  name: string
  sets: number
  reps: number
  unit: 'reps' | 'seconds'
  /** Circuit workouts: which round this is, out of `rounds`. */
  round?: number
  rounds?: number
  /** Estimated time, used to weight the progress bar. */
  estSeconds: number
  bonusRound: number
  /** Weight the user chose for this exercise, carried to its later rounds. */
  weight?: number
  status: 'pending' | 'done' | 'skipped'
}

/** Progress through a plan day during a timer. Persisted with the timer. */
export interface GuidedRun {
  planVersionId: string
  planDayId: string
  focus: DayFocus
  items: GuidedItem[]
  /** Share of the timer elapsed (0..1) when the plan was first finished. */
  planFinishedAt?: number
  /** Easy week: lighter targets, and no bonus rounds. */
  easy?: boolean
}

/** The moves a user chose for their fitness check. Versioned: the latest record wins. */
export interface CheckSetup extends RecordMeta {
  exerciseIds: string[]
}

/** One finished fitness check: the best clean count (reps or seconds) per move. Immutable. */
export interface CheckResult extends RecordMeta {
  /** The timer session this check ran in. */
  sessionId: string
  dateKey: DateKey
  results: Array<{ exerciseId: string; name: string; unit: 'reps' | 'seconds'; value: number }>
}

/** Progress through a fitness check. Persisted with the timer. */
export interface CheckRun {
  phase: 'warmup' | 'test' | 'rest' | 'cooldown'
  /** Which move the test or rest is for. */
  index: number
  moves: Array<{ exerciseId: string; name: string; unit: 'reps' | 'seconds' }>
  values: number[]
  /** Epoch ms when the warm-up began. Missing on runs saved before the warm-up was timed. */
  warmupStartedMs?: number
  /** Epoch ms when the current rest began. */
  restStartedMs?: number
}

/** A timer in progress. Stored so it survives reloads and screen lock. */
export interface ActiveTimer {
  sessionId: string
  /** Epoch ms when the timer started. */
  startedAtMs: number
  plannedSeconds: number
  /** Total ms spent paused in earlier pauses. */
  pausedTotalMs: number
  /** Epoch ms when the current pause began, if paused now. */
  pausedAtMs: number | null
  /** Present for guided workouts. */
  guided?: GuidedRun
  /** Present for a fitness check. */
  check?: CheckRun
}
