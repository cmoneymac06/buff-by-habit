import { describe, expect, it } from 'vitest'
import { MAX_PAUSE_MS } from './config'
import { completionInstantMs, elapsedSeconds, isComplete, pause, remainingSeconds, resume, startTimer } from './timer'
import { dateKeyFromInstant, addDays, weekStartOf } from './dates'

describe('timer', () => {
  const t0 = 1_000_000
  it('counts elapsed from timestamps', () => {
    const t = startTimer('s', 1200, t0)
    expect(elapsedSeconds(t, t0 + 90_000)).toBe(90)
    expect(remainingSeconds(t, t0 + 90_000)).toBe(1110)
    expect(isComplete(t, t0 + 1_199_000)).toBe(false)
    expect(isComplete(t, t0 + 1_200_000)).toBe(true)
  })

  it('does not count paused time', () => {
    let t = startTimer('s', 600, t0)
    t = pause(t, t0 + 60_000)
    t = resume(t, t0 + 120_000)
    expect(elapsedSeconds(t, t0 + 180_000)).toBe(120)
    expect(completionInstantMs(t, t0 + 700_000)).toBe(t0 + 600_000 + 60_000)
  })

  it('resumes by itself after the pause allowance runs out', () => {
    let t = startTimer('s', 3600, t0)
    t = pause(t, t0 + 10_000)
    const after = t0 + 10_000 + MAX_PAUSE_MS + 60_000
    // 10s run + 60s of running after the allowance.
    expect(elapsedSeconds(t, after)).toBe(10 + 60)
  })

  it('refuses a new pause once the allowance is spent', () => {
    let t = startTimer('s', 3600, t0)
    t = pause(t, t0)
    t = resume(t, t0 + MAX_PAUSE_MS)
    expect(pause(t, t0 + MAX_PAUSE_MS + 1000).pausedAtMs).toBeNull()
  })

  it('survives a long absence (screen locked / tab closed)', () => {
    const t = startTimer('s', 1200, t0)
    expect(isComplete(t, t0 + 5_000_000)).toBe(true)
    expect(remainingSeconds(t, t0 + 5_000_000)).toBe(0)
  })
})

describe('timezone day keys', () => {
  it('derives the local day from the instant', () => {
    const ms = Date.UTC(2026, 0, 6, 2, 30) // 02:30 UTC
    expect(dateKeyFromInstant(ms, 'UTC')).toBe('2026-01-06')
    expect(dateKeyFromInstant(ms, 'America/Los_Angeles')).toBe('2026-01-05')
    expect(weekStartOf(dateKeyFromInstant(ms, 'America/Los_Angeles'))).toBe('2026-01-05')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
