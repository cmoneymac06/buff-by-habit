import { useEffect, useRef } from 'react'
import type { Milestone } from '../domain/streak'
import { levelInfo } from '../domain/xp'
import { fanfare } from './feedback'
import { Flame, TIER_COLOR } from './Flame'

const TITLE = { week: 'Week complete!', month: 'Month complete!', quarter: 'Quarter complete!', year: 'Year complete!' } as const
const SUB = {
  week: 'You hit your weekly goal.',
  month: 'A whole month of showing up.',
  quarter: 'Three months. This is who you are now.',
  year: 'A full year. Legendary.',
} as const
const INTENSITY = { week: 1, month: 2, quarter: 3, year: 4 } as const

function Confetti({ color, count }: { color: string; count: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = (canvas.width = window.innerWidth)
    const h = (canvas.height = window.innerHeight)
    const colors = [color, '#ffffff', '#ffb347', '#4cd08a', '#ff7a2f']
    const bits = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: -20 - Math.random() * h * 0.6, r: 3 + Math.random() * 5,
      vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
      c: colors[Math.floor(Math.random() * colors.length)],
    }))
    let raf = 0
    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      for (const b of bits) {
        b.x += b.vx; b.y += b.vy; b.rot += b.vr
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.fillStyle = b.c
        ctx.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); ctx.restore()
      }
      if (bits.some((b) => b.y < h + 20)) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [color, count])
  return <canvas ref={ref} className="confetti" aria-hidden />
}

/** Full-screen celebration for one milestone. */
export function Celebration({ milestone, xpBefore, streakDays, onDone }: { milestone: Milestone; xpBefore: number; streakDays: number; onDone(): void }) {
  const color = TIER_COLOR[milestone.tier]
  const power = INTENSITY[milestone.tier]
  const before = levelInfo(xpBefore)
  const after = levelInfo(xpBefore + milestone.xp)

  useEffect(() => {
    fanfare(power)
  }, [power])

  return (
    <div className="overlay celebrate" role="dialog" aria-label={TITLE[milestone.tier]} style={{ ['--tc' as string]: color }}>
      <Confetti color={color} count={power * 70} />
      <div className="timer-body">
        <div className="burst"><Flame level={power} size={110} /></div>
        <div className="big-badge">✓</div>
        <h2 className="cel-title">{TITLE[milestone.tier]}</h2>
        <p className="muted">{SUB[milestone.tier]}</p>
        {milestone.count > 1 && <p className="cel-count">{milestone.tier[0].toUpperCase() + milestone.tier.slice(1)} ✓ #{milestone.count}</p>}
        <div className="cel-rewards">
          <div className="reward"><b>+{milestone.xp}</b><small>XP bonus</small></div>
          <div className="reward"><b>{streakDays}</b><small>day streak</small></div>
        </div>
        {after.level > before.level && <div className="levelup">Level up! You're now level {after.level} · {after.title}</div>}
        <button className="btn primary big" onClick={onDone}>Keep going</button>
      </div>
    </div>
  )
}
