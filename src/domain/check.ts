import { CHECK_INTERVAL_DAYS, CHECK_REST_SECONDS, CHECK_WARMUP_SECONDS } from './config'
import { addDays, diffDays } from './dates'
import { exerciseById } from './exercises'
import type { CheckResult, CheckRun, CheckSetup, DateKey, Equipment, Level, Limitation } from './types'

/**
 * Fitness check: a separate session of max-effort tests, bracketed by a
 * warm-up and a cool-down, run inside the normal timer so it counts as that
 * day's workout when the full clock finishes. Pure logic only.
 */

/** Moves a user may test, in the order they are offered. Bodyweight and safe to take to a clean max. */
export const TESTABLE: readonly string[] = [
  'knee_pushup', 'incline_pushup', 'pushup', 'situp', 'squat', 'plank', 'wall_sit', 'pullup', 'chinup', 'dead_hang', 'inverted_row',
]

const owns = (have: readonly Equipment[], id: string) => (exerciseById(id)?.equipment ?? []).every((q) => have.includes(q))
/** Moves that load a joint the user wants to go easy on are left out. */
const safe = (limits: readonly Limitation[], id: string) => !(exerciseById(id)?.stress ?? []).some((s) => limits.includes(s))
const ok = (have: readonly Equipment[], limits: readonly Limitation[], id: string) => !!exerciseById(id) && owns(have, id) && safe(limits, id)

/** Moves the user can test with what they own, leaving out joints they go easy on. */
export const testableMoves = (have: readonly Equipment[], limits: readonly Limitation[] = []): string[] => TESTABLE.filter((id) => ok(have, limits, id))

/** A starter list: a push, a core move, then a pull (with a bar) or legs. Each slot takes the first move that is safe for the user. */
export function suggestMoves(have: readonly Equipment[], level: Level = 'intermediate', limits: readonly Limitation[] = []): string[] {
  const slots: string[][] = [
    level === 'beginner' ? ['knee_pushup', 'incline_pushup', 'pushup'] : ['pushup', 'incline_pushup', 'knee_pushup'],
    ['situp', 'plank'],
    level === 'beginner' ? ['squat', 'wall_sit'] : ['pullup', 'squat', 'wall_sit', 'inverted_row'],
  ]
  return slots.flatMap((opts) => opts.find((id) => ok(have, limits, id)) ?? [])
}

/** The user's chosen moves, or the starter list. Moves they can no longer do are dropped. */
export function currentMoves(setups: readonly CheckSetup[], have: readonly Equipment[], level: Level = 'intermediate', limits: readonly Limitation[] = []): string[] {
  const latest = [...setups].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)
  const ids = (latest?.exerciseIds ?? suggestMoves(have, level, limits)).filter((id) => ok(have, limits, id))
  return ids.length >= 2 ? ids : suggestMoves(have, level, limits)
}

export type CheckStatus =
  | { kind: 'first' }
  | { kind: 'ready' }
  | { kind: 'locked'; availableOn: DateKey; daysLeft: number }

const latestResult = (results: readonly CheckResult[]) => [...results].sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt)).at(-1)

/** First check, ready to repeat, or locked until enough days have passed. */
export function checkStatus(results: readonly CheckResult[], today: DateKey): CheckStatus {
  const last = latestResult(results)
  if (!last) return { kind: 'first' }
  const availableOn = addDays(last.dateKey, CHECK_INTERVAL_DAYS)
  const daysLeft = diffDays(today, availableOn)
  return daysLeft > 0 ? { kind: 'locked', availableOn, daysLeft } : { kind: 'ready' }
}

/** Whether Home should nudge. The first check waits until the user has finished a workout. */
export function shouldPrompt(status: CheckStatus, completedWorkouts: number, easyWeek: boolean): boolean {
  if (easyWeek || status.kind === 'locked') return false
  return status.kind === 'ready' || completedWorkouts >= 1
}

export function startRun(moveIds: readonly string[], nowMs: number): CheckRun {
  const moves = moveIds.flatMap((id) => {
    const ex = exerciseById(id)
    return ex ? [{ exerciseId: id, name: ex.name, unit: ex.unit }] : []
  })
  return { phase: 'warmup', index: 0, moves, values: [], warmupStartedMs: nowMs }
}

/** Seconds of warm-up left. */
export const warmupLeft = (r: CheckRun, nowMs: number): number =>
  r.warmupStartedMs === undefined ? 0 : Math.max(0, CHECK_WARMUP_SECONDS - Math.floor((nowMs - r.warmupStartedMs) / 1000))

/** Warm-up is over: the first test begins. */
export const beginTests = (r: CheckRun): CheckRun => (r.phase === 'warmup' ? { ...r, phase: 'test', index: 0 } : r)

/** Records the count for the current move, then rests, or moves to the cool-down after the last one. */
export function logValue(r: CheckRun, value: number, nowMs: number): CheckRun {
  if (r.phase !== 'test') return r
  const values = [...r.values.slice(0, r.index), Math.max(0, Math.round(value))]
  if (r.index >= r.moves.length - 1) return { ...r, values, phase: 'cooldown', restStartedMs: undefined }
  return { ...r, values, phase: 'rest', restStartedMs: nowMs }
}

/** Rest is over (or skipped): the next test begins. */
export const nextTest = (r: CheckRun): CheckRun => (r.phase === 'rest' ? { ...r, phase: 'test', index: r.index + 1, restStartedMs: undefined } : r)

export const restLeft = (r: CheckRun, nowMs: number): number =>
  r.restStartedMs === undefined ? 0 : Math.max(0, CHECK_REST_SECONDS - Math.floor((nowMs - r.restStartedMs) / 1000))

export const resultsOf = (r: CheckRun): CheckResult['results'] =>
  r.moves.map((m, i) => ({ exerciseId: m.exerciseId, name: m.name, unit: m.unit, value: r.values[i] ?? 0 }))

/** What this move scored the last time it was tested before `before` (or the newest result when omitted). */
export function previousValue(results: readonly CheckResult[], exerciseId: string, beforeSessionId?: string): number | null {
  const sorted = [...results].sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt))
  const upto = beforeSessionId ? sorted.slice(0, Math.max(0, sorted.findIndex((x) => x.sessionId === beforeSessionId))) : sorted
  for (const res of upto.reverse()) {
    const hit = res.results.find((x) => x.exerciseId === exerciseId)
    if (hit) return hit.value
  }
  return null
}

/** A reachable goal for the next check: about 15% more, at least one more. */
export const targetFor = (value: number): number => Math.max(value + 1, Math.ceil(value * 1.15))

/** Every value this move has had, oldest first. */
export const historyOf = (results: readonly CheckResult[], exerciseId: string): number[] =>
  [...results]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt))
    .flatMap((r) => r.results.filter((x) => x.exerciseId === exerciseId).map((x) => x.value))
