import type { DateKey, Weekday } from './types'

const MS_DAY = 86_400_000

function toUtcMs(key: DateKey): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function fromUtcMs(ms: number): DateKey {
  const d = new Date(ms)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** The local calendar day of an instant in the given IANA timezone. */
export function dateKeyFromInstant(ms: number, timeZone: string): DateKey {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function addDays(key: DateKey, n: number): DateKey {
  return fromUtcMs(toUtcMs(key) + n * MS_DAY)
}

/** Whole days from a to b (b - a). */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / MS_DAY)
}

/** Monday = 0 ... Sunday = 6. */
export function weekdayOf(key: DateKey): Weekday {
  const jsDay = new Date(toUtcMs(key)).getUTCDay() // Sun = 0
  return ((jsDay + 6) % 7) as Weekday
}

export function weekStartOf(key: DateKey): DateKey {
  return addDays(key, -weekdayOf(key))
}

export function weekEndOf(key: DateKey): DateKey {
  return addDays(weekStartOf(key), 6)
}

export function nextWeekStart(key: DateKey): DateKey {
  return addDays(weekStartOf(key), 7)
}

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const WEEKDAY_LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const

export function formatKey(key: DateKey): string {
  return new Date(toUtcMs(key)).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function formatShort(key: DateKey): string {
  return new Date(toUtcMs(key)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' })
}
