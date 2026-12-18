import { formatShort } from '../domain/dates'
import { DEFAULT_TIERS, type TierId } from '../domain/config'
import { livesLeft, projectedFinish, tierBlocks } from '../domain/tierView'
import type { AppState } from '../state/useApp'
import { TIER_COLOR } from './Flame'

const WINDOW_TEXT = {
  week: 'Hit your weekly goal.',
  month: '4 weeks in a row of hitting your weekly goal.',
  quarter: '13 weeks of hitting your weekly goal.',
  year: '52 weeks of hitting your weekly goal.',
} as const

export function Hearts({ left, total, risk }: { left: number; total: number; risk?: boolean }) {
  if (total > 6) return <span className={risk ? 'hearts risk' : 'hearts'}>{left > 0 ? '♥' : '♡'} {left}</span>
  return (
    <span className={risk ? 'hearts risk' : 'hearts'} aria-label={`${left} of ${total} lives left`}>
      {'♥'.repeat(left)}{'♡'.repeat(total - left)}
    </span>
  )
}

export function TierDetail({ app, id, onClose }: { app: AppState; id: TierId; onClose(): void }) {
  const ev = app.evaluation
  const t = ev.tiers.find((x) => x.id === id)
  if (!t) return null
  const color = TIER_COLOR[id]
  const blocks = tierBlocks(ev, id)
  const { left, total } = livesLeft(ev, id)
  const finish = projectedFinish(ev, id)
  const cw = ev.currentWeek
  const big = blocks.length <= 13
  const label = id === 'week' ? 'Week' : t.label

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={`${label} details`} style={{ ['--tc' as string]: color }} onClick={(e) => e.stopPropagation()}>
        <div className="week-head">
          <h2 style={{ color, margin: 0 }}>{label} ✓</h2>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        <p className="muted" style={{ marginTop: 6 }}>{WINDOW_TEXT[id]}</p>

        <h3>{id === 'week' ? 'Recent weeks' : 'This round'}</h3>
        <div className={big ? 'blocks big' : 'blocks'} aria-label="Weeks in this round">
          {blocks.map((b, i) => (
            <div key={i} className={`blk ${b.state}`} title={b.weekStart ?? 'coming up'}>
              {big && (b.state === 'clean' ? '✓' : b.state === 'missed' ? `−${b.misses}` : b.state === 'current' ? '•' : '')}
            </div>
          ))}
        </div>
        <p className="hint legend">✓ clean week · −n lives lost · • this week · empty = still to come</p>

        <div className="detail-grid">
          <div><small className="muted">Lives left</small><div><Hearts left={left} total={total} risk={t.atRisk} /></div></div>
          <div><small className="muted">Finished</small><div><b>×{t.completions}</b></div></div>
          <div><small className="muted">Best run</small><div><b>{t.longestStreakWeeks} wk</b></div></div>
          <div><small className="muted">Bonus</small><div><b>+{ev.milestones.find((m) => m.tier === id)?.xp ?? { week: 100, month: 400, quarter: 1500, year: 6000 }[id]} XP</b></div></div>
        </div>

        {t.atRisk ? (
          <p className="note bad">This week already costs you here. Finish the week to keep the rest alive.</p>
        ) : finish ? (
          <p className="note">On track to finish by <b>{formatShort(finish)}</b> if every remaining week hits your goal.</p>
        ) : null}

        <p className="hint">While this round lasts, every workout earns +{DEFAULT_TIERS.find((x) => x.id === id)?.xpBonus.toFixed(1)}× XP. You're earning {ev.xpMultiplier.toFixed(1)}× in total right now.</p>

        {id !== 'week' && (
          <p className="hint">
            Each missed workout in a week costs 1 life. At 0 lives this round restarts, but what you've already finished stays yours.
            {cw && cw.stillNeeded > 0 && left > 0 ? ` Skipping what's left this week would leave you ${Math.max(0, left - cw.stillNeeded)} here.` : ''}
          </p>
        )}
      </div>
    </div>
  )
}
