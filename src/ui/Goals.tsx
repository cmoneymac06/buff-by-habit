import { useState } from 'react'
import type { TierId } from '../domain/config'
import { formatKey, formatShort } from '../domain/dates'
import { livesLeft, projectedFinish } from '../domain/tierView'
import { levelInfo } from '../domain/xp'
import type { AppState } from '../state/useApp'
import { TIER_COLOR } from './Flame'
import { Hearts, TierDetail } from './TierDetail'

export function Goals({ app }: { app: AppState }) {
  const [detail, setDetail] = useState<TierId | null>(null)
  const ev = app.evaluation
  const cw = ev.currentWeek
  const level = levelInfo(ev.xp)
  const recent = [...ev.milestones].reverse().slice(0, 8)

  return (
    <div className="stack">
      <section className="card">
        <div className="week-head">
          <h3>Level {level.level} · {level.title}</h3>
          <span className="muted">{level.xp.toLocaleString()} XP</span>
        </div>
        <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round(level.progress * 100)}%` }} /></div>
        <p className="hint">{(level.xpForNext - level.xpIntoLevel).toLocaleString()} XP to level {level.level + 1} · earning {ev.xpMultiplier.toFixed(2)}× per workout</p>
      </section>

      <div className="week-head" style={{ margin: '4px 4px 0' }}><h3>Checkmarks</h3><small className="muted">tap for details</small></div>
      {ev.tiers.map((t) => {
        const { left, total } = livesLeft(ev, t.id)
        const finish = projectedFinish(ev, t.id)
        const isWeek = t.id === 'week'
        const progress = isWeek && cw ? cw.daysDone.length / cw.quota : t.progress
        const sub = isWeek
          ? `${cw?.daysDone.length ?? 0} of ${cw?.quota ?? 0} workouts this week`
          : t.atRisk ? 'At risk this week' : `${t.windowWeeks} of ${t.spanWeeks} weeks${finish ? ` · by ${formatShort(finish)}` : ''}`
        return (
          <button key={t.id} className={t.completions > 0 ? 'goal-card earned' : 'goal-card'} style={{ ['--tc' as string]: TIER_COLOR[t.id] }} onClick={() => setDetail(t.id)}>
            <div className="badge-circle sm">{t.completions > 0 ? '✓' : '·'}</div>
            <div className="goal-main">
              <div className="tier-top">
                <b style={{ color: TIER_COLOR[t.id] }}>{t.label} ✓ <span className="muted">×{t.completions}</span></b>
                <Hearts left={left} total={total} risk={t.atRisk} />
              </div>
              <div className="tier-sub muted">{sub}</div>
              <div className="mini-bar"><div style={{ width: `${Math.round(progress * 100)}%`, background: TIER_COLOR[t.id] }} /></div>
            </div>
          </button>
        )
      })}

      <section className="card">
        <h3>Recent checkmarks</h3>
        {recent.length === 0 && <p className="muted">Hit your weekly goal to earn your first one.</p>}
        <ul className="list">
          {recent.map((m) => (
            <li key={m.id}>
              <span style={{ color: TIER_COLOR[m.tier] }}>{m.tier[0].toUpperCase() + m.tier.slice(1)} ✓ #{m.count}</span>
              <span className="muted">week of {formatKey(m.weekStart)} · +{m.xp} XP</span>
            </li>
          ))}
        </ul>
      </section>
      {detail && <TierDetail app={app} id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
