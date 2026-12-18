/** The streak flame. Burns brighter as longer tiers become active; goes out when broken. */
export function Flame({ level, out, size = 120 }: { level: number; out?: boolean; size?: number }) {
  const cls = out ? 'flame out' : `flame l${Math.min(4, Math.max(0, level))}`
  return (
    <svg className={cls} viewBox="0 0 512 512" width={size} height={size} aria-hidden>
      <path className="flame-outer" d="M276 50c12 76-36 104-70 150-38 52-34 118 10 158-68-8-116-60-116-124 0-60 32-94 58-126 18-22 22-46 20-80 44 12 94 4 98 22z" />
      <path className="flame-inner" d="M296 236c4 46-30 64-46 94-14 28-4 62 24 78-50-4-86-38-86-84 0-44 30-62 46-88 14-20 16-34 14-54 32 12 46 26 48 54z" />
    </svg>
  )
}

export const TIER_COLOR = { week: '#ff7a2f', month: '#ffb347', quarter: '#b388ff', year: '#4cd0ff' } as const
