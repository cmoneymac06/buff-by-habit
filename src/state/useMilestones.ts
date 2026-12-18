import { useCallback, useEffect, useState } from 'react'
import type { Milestone } from '../domain/streak'

const KEY = 'streak.seenMilestones'

function read(): Set<string> | null {
  try {
    const v = localStorage.getItem(KEY)
    return v ? new Set(JSON.parse(v) as string[]) : null
  } catch {
    return null
  }
}
function write(s: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...s]))
  } catch {
    /* storage unavailable: celebrations just may repeat after a reload */
  }
}

/**
 * Milestones the user has not been shown yet. The first time this runs on a
 * device, everything already earned is marked as seen so old history does not
 * replay as a pile of celebrations.
 */
export function useMilestoneQueue(milestones: readonly Milestone[], ready: boolean) {
  const [seen, setSeen] = useState<Set<string> | null>(() => read())

  useEffect(() => {
    if (!ready || seen) return
    const all = new Set(milestones.map((m) => m.id))
    write(all)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeen(all)
  }, [ready, seen, milestones])

  const markSeen = useCallback((id: string) => {
    setSeen((prev) => {
      const next = new Set(prev ?? [])
      next.add(id)
      write(next)
      return next
    })
  }, [])

  const order = { week: 0, month: 1, quarter: 2, year: 3 } as const
  const pending = seen
    ? milestones.filter((m) => !seen.has(m.id)).sort((a, b) => order[a.tier] - order[b.tier] || a.count - b.count)
    : []
  return { pending, markSeen }
}
