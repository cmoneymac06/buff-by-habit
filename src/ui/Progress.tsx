import { levelInfo } from '../domain/xp'
import type { AppState } from '../state/useApp'
import { TIER_COLOR } from './Flame'
import { Shields } from './Shields'

const MEANING = {
  week: 'Hit your weekly number.',
  month: '4 weeks in a row.',
  quarter: '13 weeks in a row.',
  year: '52 weeks in a row.',
} as const

export function Progress({ app }: { app: AppState }) {
  const ev = app.evaluation
  const level = levelInfo(ev.xp)
  const cost = ev.currentWeek?.cost ?? 'none'

  return (
    <div className="stack">
      <section className="card rank-card">
        <div className="rank-title">{level.title}</div>
        <div className="rank-level">Level {level.level}</div>
        <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round(level.progress * 100)}%` }} /></div>
        <p className="hint">{level.xp.toLocaleString()} XP · {(level.xpForNext - level.xpIntoLevel).toLocaleString()} to level {level.level + 1}</p>
      </section>

      <section className="card">
        <div className="week-head"><h3>Streak bonus</h3><b className="mult">x{ev.xpMultiplier.toFixed(1)} XP</b></div>
        <p className="muted" style={{ margin: '4px 0 10px' }}>
          {ev.streakWeeks} {ev.streakWeeks === 1 ? 'week' : 'weeks'} in a row. Each week you hit your number adds x0.1, up to x{ev.multiplierMax.toFixed(1)}.
        </p>
        <div className="week-head">
          <span>Shields</span>
          <Shields left={ev.shields} total={ev.maxShields} risk={cost !== 'none'} />
        </div>
        <p className="hint">A missed week uses a shield and your bonus stays. With none left, the bonus drops two steps. A week you hit your number earns one back. Your level never goes down.</p>
      </section>

      <span className="eyebrow">Achievements</span>
      {ev.tiers.map((t) => (
        <div key={t.id} className={t.completions > 0 ? 'goal-card earned' : 'goal-card'} style={{ ['--tc' as string]: TIER_COLOR[t.id] }}>
          <div className="badge-circle sm">{t.completions > 0 ? '✓' : '·'}</div>
          <div className="goal-main">
            <div className="tier-top">
              <b style={{ color: TIER_COLOR[t.id] }}>{t.label} <span className="muted">x{t.completions}</span></b>
              <small className="muted">{MEANING[t.id]}</small>
            </div>
            <div className="mini-bar"><div style={{ width: `${Math.round(t.progress * 100)}%`, background: TIER_COLOR[t.id] }} /></div>
          </div>
        </div>
      ))}
    </div>
  )
}
