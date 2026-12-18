import { MAX_PAUSE_MS } from './config'
import type { ActiveTimer } from './types'

/**
 * Timer math is based on timestamps, never on counting ticks, so it stays
 * correct across screen lock, background tabs and reloads.
 * Pausing is limited: once total paused time exceeds the allowance, the
 * clock runs again on its own.
 */

export function startTimer(sessionId: string, plannedSeconds: number, nowMs: number): ActiveTimer {
  return { sessionId, startedAtMs: nowMs, plannedSeconds, pausedTotalMs: 0, pausedAtMs: null }
}

export function pausedMs(t: ActiveTimer, nowMs: number): number {
  const current = t.pausedAtMs === null ? 0 : Math.max(0, nowMs - t.pausedAtMs)
  return Math.min(MAX_PAUSE_MS, t.pausedTotalMs + current)
}

export function pauseRemainingMs(t: ActiveTimer, nowMs: number): number {
  return MAX_PAUSE_MS - pausedMs(t, nowMs)
}

export function elapsedSeconds(t: ActiveTimer, nowMs: number): number {
  const ms = nowMs - t.startedAtMs - pausedMs(t, nowMs)
  return Math.max(0, Math.floor(ms / 1000))
}

export function remainingSeconds(t: ActiveTimer, nowMs: number): number {
  return Math.max(0, t.plannedSeconds - elapsedSeconds(t, nowMs))
}

export function isComplete(t: ActiveTimer, nowMs: number): boolean {
  return elapsedSeconds(t, nowMs) >= t.plannedSeconds
}

export function isPaused(t: ActiveTimer): boolean {
  return t.pausedAtMs !== null
}

export function pause(t: ActiveTimer, nowMs: number): ActiveTimer {
  if (t.pausedAtMs !== null || pauseRemainingMs(t, nowMs) <= 0) return t
  return { ...t, pausedAtMs: nowMs }
}

export function resume(t: ActiveTimer, nowMs: number): ActiveTimer {
  if (t.pausedAtMs === null) return t
  return { ...t, pausedTotalMs: pausedMs(t, nowMs), pausedAtMs: null }
}

/** Wall-clock instant at which the timer reaches its planned length. */
export function completionInstantMs(t: ActiveTimer, nowMs: number): number {
  // Valid when evaluated at/after completion: start + planned + paused time.
  return t.startedAtMs + t.plannedSeconds * 1000 + pausedMs(t, nowMs)
}

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
