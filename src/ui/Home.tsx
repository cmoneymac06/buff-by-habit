import { addDays, WEEKDAY_LETTER } from '../domain/dates'
import { FOCUS_LABEL } from '../domain/exercises'
import { homeAlert, neededRestDays } from '../domain/tierView'
import type { Weekday } from '../domain/types'
import type { AppState } from '../state/useApp'
import { Flame } from './Flame'
import { Shields } from './Shields'
import { flameLevel } from '../domain/tierView'
import { levelInfo } from '../domain/xp'

export function Home({ app, onStart, onOpenPlan }: { app: AppState; onStart(): void; onOpenPlan(): void }) {
  const { evaluation: ev, today } = app
  const cw = ev.currentWeek
  const goal = ev.goal
  if (!goal || !cw) return <div className="card"><p>Your goal starts {app.goals[0]?.effectiveFrom}.</p></div>

  const broken = cw.cost === 'drop'
  const todayDone = cw.daysDone.includes(today)
  const level = levelInfo(ev.xp)
  const spare = cw.remainingDays - cw.stillNeeded
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(cw.weekStart, i))
  const alert = homeAlert(ev)
  const needed = neededRestDays(cw, goal.plannedWeekdays, today)

  let status: string
  if (broken) status = 'Streak restarts this week.'
  else if (cw.cost === 'shield') status = 'This week uses a shield.'
  else if (cw.stillNeeded === 0) status = 'Week complete.'
  else status = `${cw.stillNeeded} more this week`

  return (
    <div className="stack home">
      <section className={broken ? 'hero-rank broken' : 'hero-rank'}>
        <div className="rank-title">{level.title}</div>
        <div className="rank-level">Level {level.level}</div>
        <div className="bar-track wide"><div className="bar-fill" style={{ width: `${Math.round(level.progress * 100)}%` }} /></div>
        <small className="muted">{(level.xpForNext - level.xpIntoLevel).toLocaleString()} XP to level {level.level + 1}</small>
        <div className="streak-line">
          <Flame level={flameLevel(ev)} out={broken || ev.streakDays === 0} size={22} />
          <span>{ev.streakDays} day streak · x{ev.xpMultiplier.toFixed(1)} XP</span>
          <Shields left={ev.shields} total={ev.maxShields} risk={cw.cost !== 'none'} />
        </div>
        <p className={broken ? 'status bad' : spare === 0 && cw.stillNeeded > 0 ? 'status warn' : 'status'}>{status}</p>
      </section>

      {alert && (
        <div className={`alert ${alert.kind}`}><span>{alert.text}</span></div>
      )}

      <section className="card">
        <div className="week-head">
          <h3>This week</h3>
          <span className="muted">{cw.daysDone.length} / {cw.quota}</span>
        </div>
        <div className="dots">
          {weekDays.map((d, i) => {
            const done = cw.daysDone.includes(d)
            const planned = goal.plannedWeekdays.includes(i as Weekday) || needed.has(d)
            const cls = `dot ${done ? 'done' : planned ? 'plan' : 'rest'} ${d === today ? 'today' : ''}`
            return (
              <div key={d} className={cls} aria-label={`${WEEKDAY_LETTER[i]}: ${done ? 'done' : planned ? 'workout day' : 'rest day'}`}>
                <span>{WEEKDAY_LETTER[i]}</span>
                <i>{done ? '✓' : planned ? '' : '☾'}</i>
              </div>
            )
          })}
        </div>
      </section>

      <button className="btn primary big" onClick={onStart} disabled={!!app.timer}>
        {todayDone ? 'Another workout' : `Start ${goal.minutesPerWorkout}-minute workout`}
      </button>
      {app.nextDay ? (
        <button className="btn" onClick={onOpenPlan}>
          {FOCUS_LABEL[app.nextDay.focus]} day · {app.nextDay.exercises.length} exercises{app.suggestions[app.nextDay.id] ? ' · level up ready' : app.variety.easyOffer || app.variety.swapOffer ? ' · something new ready' : app.variety.easyWeek ? ' · easy week' : ''}
        </button>
      ) : (
        <button className="btn" onClick={onOpenPlan}>Set up your workout plan</button>
      )}
    </div>
  )
}
