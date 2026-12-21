import { useState } from 'react'
import type { TierId } from '../domain/config'
import { addDays, WEEKDAY_LETTER } from '../domain/dates'
import { FOCUS_LABEL } from '../domain/exercises'
import { homeAlert, neededRestDays } from '../domain/tierView'
import type { Weekday } from '../domain/types'
import type { AppState } from '../state/useApp'
import { Flame } from './Flame'
import { CheckPrompt } from './Check'
import { TierDetail } from './TierDetail'

export function Home({ app, onStart, onOpenPlan, onCheck }: { app: AppState; onStart(): void; onOpenPlan(): void; onCheck(): void }) {
  const [detail, setDetail] = useState<TierId | null>(null)
  const { evaluation: ev, today } = app
  const cw = ev.currentWeek
  const goal = ev.goal
  if (!goal || !cw) return <div className="card"><p>Your goal starts {app.goals[0]?.effectiveFrom}.</p></div>

  const broken = cw.lockedMisses > 0
  const todayDone = cw.daysDone.includes(today)
  const activeTiers = ev.tiers.filter((t) => t.active && !t.atRisk).length
  const spare = cw.remainingDays - cw.stillNeeded
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(cw.weekStart, i))
  const alert = homeAlert(ev)
  const needed = neededRestDays(cw, goal.plannedWeekdays, today)

  let status: string
  if (broken) status = 'Streak broken this week.'
  else if (cw.stillNeeded === 0) status = 'Week complete.'
  else status = `${cw.stillNeeded} more this week`

  return (
    <div className="stack home">
      <section className={broken ? 'hero-streak broken' : 'hero-streak'}>
        <Flame level={activeTiers} out={broken || ev.streakDays === 0} />
        <div className="streak-num">{ev.streakDays}</div>
        <div className="streak-label">day streak</div>
        <p className={broken ? 'status bad' : spare === 0 && cw.stillNeeded > 0 ? 'status warn' : 'status'}>{status}</p>
      </section>

      {alert && (
        <button className={`alert ${alert.kind}`} onClick={() => setDetail(alert.tier)}>
          <span>{alert.text}</span><b aria-hidden>›</b>
        </button>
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

      <CheckPrompt app={app} onStart={onCheck} />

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
      {detail && <TierDetail app={app} id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
