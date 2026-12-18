/** Levels: cumulative XP needed to reach level L is 100 * (L-1)^1.8. */
export function xpToReach(level: number): number {
  return level <= 1 ? 0 : Math.round(100 * Math.pow(level - 1, 1.8))
}

const TITLES: { from: number; title: string }[] = [
  { from: 1, title: 'Starter' },
  { from: 5, title: 'Regular' },
  { from: 10, title: 'Committed' },
  { from: 20, title: 'Iron' },
  { from: 35, title: 'Unbreakable' },
]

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
  const title = [...TITLES].reverse().find((t) => level >= t.from)!.title
  return {
    level,
    title,
    xp,
    xpIntoLevel: xp - base,
    xpForNext: next - base,
    progress: (xp - base) / (next - base),
  }
}
