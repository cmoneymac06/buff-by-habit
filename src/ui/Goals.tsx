import { useState } from 'react'
import type { TierId } from '../domain/config'
import { livesLeft } from '../domain/tierView'
import { levelInfo } from '../domain/xp'
import type { AppState } from '../state/useApp'
import { TIER_COLOR } from './Flame'
import { CheckCard } from './Check'
import { Hearts, TierDetail } from './TierDetail'

export function Goals({ app, onCheck }: { app: AppState; onCheck(): void }) {
  const [detail, setDetail] = useState<TierId | null>(null)
  const ev = app.evaluation
  const cw = ev.currentWeek
  const level = levelInfo(ev.xp)

  return (
    <div className="stack">
      <section className="card">
        <div className="week-head">
          <h3>Level {level.level} · {level.title}</h3>
          <span className="muted">{level.xp.toLocaleString()} XP</span>
        </div>
        <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round(level.progress * 100)}%` }} /></div>
        <p className="hint">{(level.xpForNext - level.xpIntoLevel).toLocaleString()} XP to level {level.level + 1}</p>
      </section>

      {ev.milestones.length === 0 && (
        <p className="hint" style={{ margin: '0 4px' }}>Hit your weekly number to finish a Week. Keep it going for a Month, a Quarter, a Year. Hearts are lives: each missed workout costs one.</p>
      )}

      {ev.tiers.map((t) => {
        const { left, total } = livesLeft(ev, t.id)
        const progress = t.id === 'week' && cw ? cw.daysDone.length / cw.quota : t.progress
        return (
          <button key={t.id} className={t.completions > 0 ? 'goal-card earned' : 'goal-card'} style={{ ['--tc' as string]: TIER_COLOR[t.id] }} onClick={() => setDetail(t.id)}>
            <div className="badge-circle sm">{t.completions > 0 ? '✓' : '·'}</div>
            <div className="goal-main">
              <div className="tier-top">
                <b style={{ color: TIER_COLOR[t.id] }}>{t.label} ✓ <span className="muted">×{t.completions}</span></b>
                <Hearts left={left} total={total} risk={t.atRisk} />
              </div>
              <div className="mini-bar"><div style={{ width: `${Math.round(progress * 100)}%`, background: TIER_COLOR[t.id] }} /></div>
            </div>
          </button>
        )
      })}

      <CheckCard app={app} onStart={onCheck} />

      {detail && <TierDetail app={app} id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
