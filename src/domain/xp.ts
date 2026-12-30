/** Levels: cumulative XP needed to reach level L is 100 * (L-1)^1.8. */
export function xpToReach(level: number): number {
  return level <= 1 ? 0 : Math.round(100 * Math.pow(level - 1, 1.8))
}

/** Titles by level. They come often at first and then spread out. Past the last one, a star is added every STAR_EVERY levels. */
const TITLES: { from: number; title: string }[] = [
  { from: 1, title: 'Starter' },
  { from: 5, title: 'Regular' },
  { from: 10, title: 'Committed' },
  { from: 15, title: 'Strong' },
  { from: 20, title: 'Iron' },
  { from: 30, title: 'Relentless' },
  { from: 40, title: 'Unbreakable' },
  { from: 50, title: 'Legend' },
]
export const STAR_EVERY = 25

/** The title for a level, with stars once it passes the last one. */
export function titleFor(level: number): string {
  const last = TITLES[TITLES.length - 1]
  if (level >= last.from + STAR_EVERY) return `${last.title} ${'★'.repeat(Math.floor((level - last.from) / STAR_EVERY))}`
  return [...TITLES].reverse().find((t) => level >= t.from)!.title
}

export interface LevelInfo {
  level: number
  title: string
  xp: number
  xpIntoLevel: number
  xpForNext: number
  progress: number
}

export function levelInfo(xp: number): LevelInfo {
  let level = 1
  while (xpToReach(level + 1) <= xp) level++
  const base = xpToReach(level)
  const next = xpToReach(level + 1)
  const title = titleFor(level)
  return {
    level,
    title,
    xp,
    xpIntoLevel: xp - base,
    xpForNext: next - base,
    progress: (xp - base) / (next - base),
  }
}
