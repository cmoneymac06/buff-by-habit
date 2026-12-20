import { useEffect, useState } from 'react'
import { MAX_PAUSE_MS } from '../domain/config'
import { describeChange } from '../domain/progression'
import { FOCUS_LABEL, exerciseById, isWeighted } from '../domain/exercises'
import { formatWeight, lastWeight, suggestWeight, weightStep } from '../domain/weights'
import { currentIndex, progressOf } from '../domain/guided'
import { elapsedSeconds, formatClock, isComplete, isPaused, pauseRemainingMs, remainingSeconds } from '../domain/timer'
import type { GuidedItem } from '../domain/types'
import type { AppState } from '../state/useApp'
import { celebrate, useWakeLock } from './feedback'
import { Flame } from './Flame'
import { target } from './PlanScreen'

/** Target text for a guided item. In a circuit each item is a single set. */
function itemTarget(x: GuidedItem, ex?: { unit: string }) {
  if (x.round !== undefined || x.sets === 1) return `${x.reps}${x.unit === 'seconds' ? ' sec' : ' reps'}`
  return target(x, ex as never)
}

const PACE_TEXT = { ahead: 'Ahead of pace', on: 'On pace', behind: 'Behind pace' } as const

function GuidedPanel({ app, timeFraction, paused }: { app: AppState; timeFraction: number; paused: boolean }) {
  const run = app.timer!.guided!
  const prog = progressOf(run, timeFraction)
  const idx = currentIndex(run)
  const current = run.items[idx] as GuidedItem | undefined
  const base = run.items.filter((x) => x.bonusRound === 0)
  const bonus = run.items.filter((x) => x.bonusRound > 0)
  const upcoming = run.items.slice(idx + 1).filter((x) => x.status === 'pending').slice(0, 4)
  const ex = current ? exerciseById(current.exerciseId) : undefined
  const isBonus = (current?.bonusRound ?? 0) > 0
  const unit = app.preferences?.weightUnit ?? 'lb'
  const last = current && isWeighted(ex) ? lastWeight(current.exerciseId, app.sessions, app.details) : null
  const step = weightStep(unit)
  const sw = current && !run.easy && isWeighted(ex) ? suggestWeight(current.exerciseId, app.sessions, app.details) : null
  const offer = sw && sw.to.unit === unit && (current?.weight ?? 0) < sw.to.weight ? sw : null

  return (
    <div className="guided">
      <div className="g-head">
        <span className="muted">
          {FOCUS_LABEL[run.focus]} day · {current?.round !== undefined ? `Round ${current.round} of ${current.rounds}` : `${prog.done}/${prog.total} done`}
        </span>
        {prog.pace && <span className={`pace ${prog.pace}`}>{PACE_TEXT[prog.pace]}</span>}
      </div>
      <div className="segbar" role="progressbar" aria-valuemin={0} aria-valuemax={base.length} aria-valuenow={prog.done} aria-label="Workout progress">
        {base.map((x) => (
          <div key={x.key} className={`seg ${x.status} ${x.key === current?.key ? 'current' : ''}`} style={{ flexGrow: x.estSeconds }} title={x.name} />
        ))}
        {bonus.map((x) => (
          <div key={x.key} className={`seg bonus ${x.status} ${x.key === current?.key ? 'current' : ''}`} style={{ flexGrow: x.estSeconds / 2 }} title={`Bonus: ${x.name}`} />
        ))}
      </div>

      {current ? (
        <div className={isBonus ? 'now-card bonus' : 'now-card'}>
          {isBonus && <span className="badge gold">Bonus round {current.bonusRound}</span>}
          {run.easy && !isBonus && <span className="badge">Easy week</span>}
          <small className="muted">{isBonus ? 'Plan finished early. Keep going until the timer ends.' : 'Now'}</small>
          <div className="now-name">{current.name}</div>
          <div className="now-target">{itemTarget(current, ex)}</div>
          {ex?.tip && <small className="muted">{ex.tip}</small>}
          {current && isWeighted(ex) && (
            <div className="weight-row">
              <div className="mini-step weight">
                <button aria-label="Less weight" disabled={paused} onClick={() => void app.setWeight(Math.max(0, (current.weight ?? last?.weight ?? step) - step) || undefined)}>−</button>
                <input aria-label={`Weight in ${unit}`} inputMode="decimal" placeholder="Weight" disabled={paused} value={current.weight ?? ''}
                  onChange={(e) => { const n = parseFloat(e.target.value); void app.setWeight(Number.isFinite(n) && n > 0 ? n : undefined) }} />
                <span className="muted">{unit}</span>
                <button aria-label="More weight" disabled={paused} onClick={() => void app.setWeight((current.weight ?? last?.weight ?? 0) + step)}>+</button>
              </div>
              {offer && (
                <button className="btn" disabled={paused} onClick={() => void app.setWeight(offer.to.weight)}>
                  Ready for more? Try {formatWeight(offer.to.weight, offer.to.unit)}
                </button>
              )}
              <small className="muted">{run.easy && last ? 'Easy week: go lighter than usual' : last ? `Last time: ${formatWeight(last.weight, last.unit)}` : 'First time: enter what you use'}</small>
            </div>
          )}
          {current.round !== undefined && current.round > 1 && run.items[idx - 1]?.round !== current.round && (
            <small className="muted">New round. Take a short breather first.</small>
          )}
          <div className="row">
            <button className="btn ghost" onClick={() => void app.skipExercise()} disabled={paused}>Skip</button>
            <button className="btn primary" onClick={() => void app.completeExercise()} disabled={paused}>Done</button>
          </div>
        </div>
      ) : (
        <div className="now-card"><div className="now-name">{run.easy ? 'Easy week: all done' : 'All bonus rounds done'}</div><small className="muted">{run.easy ? 'Stretch or take a walk until the timer ends.' : 'Rest until the timer ends.'}</small></div>
      )}

      {upcoming.length > 0 && (
        <ul className="list upcoming">
          {upcoming.map((x) => (
            <li key={x.key}><span>{x.name}</span><span className="muted">{x.round !== undefined && x.round !== current?.round ? `R${x.round} · ` : ''}{itemTarget(x, exerciseById(x.exerciseId))}</span></li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TimerScreen({ app, onClose }: { app: AppState; onClose(): void }) {
  const timer = app.timer
  const [now, setNow] = useState(() => Date.now())
  const [confirmEnd, setConfirmEnd] = useState(false)

  useWakeLock(!!timer)

  useEffect(() => {
    if (!timer) return
    const id = setInterval(() => setNow(Date.now()), 250)
    const refresh = () => setNow(Date.now())
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [timer])

  const complete = !!timer && isComplete(timer, now)
  const { finishTimer } = app
  useEffect(() => {
    if (!complete) return
    void finishTimer(true).then((s) => {
      if (s) celebrate()
    })
  }, [complete, finishTimer])

  if (!timer) return null

  const paused = isPaused(timer)
  const left = remainingSeconds(timer, now)
  const total = timer.plannedSeconds
  const frac = 1 - left / total
  const pauseLeft = Math.ceil(pauseRemainingMs(timer, now) / 1000)
  const r = 120
  const c = 2 * Math.PI * r
  const guided = !!timer.guided

  return (
    <div className="overlay">
      <div className={guided ? 'timer-body top' : 'timer-body'}>
        <p className="muted">{paused ? 'Paused' : guided ? '' : 'Keep going'}</p>
        <div className={guided ? 'timer-ring small' : 'timer-ring'}>
          <svg viewBox="0 0 260 260" aria-hidden>
            <circle cx="130" cy="130" r={r} className="track" />
            <circle cx="130" cy="130" r={r} className="bar" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 130 130)" />
          </svg>
          <div className="timer-clock" role="timer" aria-live="off">{formatClock(left)}</div>
        </div>
        {!guided && <p className="hint">{formatClock(elapsedSeconds(timer, now))} done · {Math.round(frac * 100)}%</p>}

        {guided && <GuidedPanel app={app} timeFraction={frac} paused={paused} />}

        <div className="row">
          {paused ? (
            <button className="btn primary" onClick={() => void app.resumeTimer()}>Resume</button>
          ) : (
            <button className="btn" onClick={() => void app.pauseTimer()} disabled={pauseLeft <= 0}>
              Pause {pauseLeft < MAX_PAUSE_MS / 1000 ? `(${formatClock(pauseLeft)} left)` : ''}
            </button>
          )}
          <button className="btn ghost" onClick={() => setConfirmEnd(true)}>End</button>
        </div>

        {confirmEnd && (
          <div className="card confirm">
            <p>Ending early won't count toward your streak. Partial sessions over a minute are saved to history.</p>
            <div className="row">
              <button className="btn" onClick={() => setConfirmEnd(false)}>Keep going</button>
              <button className="btn danger" onClick={() => void app.finishTimer(false).then(() => onClose())}>End workout</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Counts up from `from` to `to` so the streak number visibly ticks. */
function useCountUp(from: number, to: number, ms = 700) {
  const [v, setV] = useState(from)
  useEffect(() => {
    if (from === to) return
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      setV(Math.round(from + (to - from) * k))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    const delay = setTimeout(() => { raf = requestAnimationFrame(tick) }, 350)
    return () => { clearTimeout(delay); cancelAnimationFrame(raf) }
  }, [from, to, ms])
  return v
}

export function CompletionScreen({ app, onClose }: { app: AppState; onClose(): void }) {
  const res = app.lastResult
  const ev = app.evaluation
  const detail = res?.detail ?? null
  const earned = res ? ev.xpBySessionId[res.session.id] ?? 0 : 0
  // This workout is the first of its day (and so adds a streak day) when it earned XP.
  const to = ev.streakDays
  const from = earned > 0 ? Math.max(0, to - 1) : to
  const shown = useCountUp(from, to)
  const planned = detail?.exercises.filter((x) => x.bonusRound === 0) ?? []
  const doneCount = planned.filter((x) => x.status === 'done').length
  const sg = detail?.planDayId && !detail.easy ? app.suggestions[detail.planDayId] : undefined
  const [applied, setApplied] = useState(false)
  const weekly = ev.goal?.plannedWeekdays.length ?? 0
  const firstWorkout = app.sessions.filter((x) => x.completed).length === 1

  return (
    <div className="overlay">
      <div className="timer-body top">
        <Flame level={ev.tiers.filter((t) => t.active && !t.atRisk).length} size={96} />
        <div className="streak-num">{shown}</div>
        <div className="streak-label">day streak{from !== to ? ' · +1' : ''}</div>
        <p className="xp-pop">+{earned} XP</p>
        {detail && <p className="muted">{doneCount} of {planned.length} exercises done</p>}
        {detail?.tooLight && (
          <div className="card suggest">
            <b>That plan was too light for you today.</b>
            <p className="muted">You finished with time to spare, so bonus rounds filled the rest.</p>
          </div>
        )}
        {sg && !applied && (
          <div className="card suggest">
            <b>{sg.reason === 'tooLight' ? 'Next time, try this:' : 'You\'ve nailed this one. Level up:'}</b>
            <ul>{sg.changes.map((c) => <li key={c.exerciseId}>{describeChange(c)}</li>)}</ul>
            <div className="row">
              <button className="btn ghost" onClick={() => setApplied(true)}>Not now</button>
              <button className="btn primary" onClick={() => { void app.acceptSuggestion(sg); setApplied(true) }}>Make it harder</button>
            </div>
          </div>
        )}
        {firstWorkout && (
          <div className="card suggest tip">
            <b>Your first workout is done!</b>
            <ul>
              <li>XP builds your level. You earned {earned}.</li>
              <li>Your streak counts workout days.</li>
              <li>Hit your weekly number ({weekly} {weekly === 1 ? 'workout' : 'workouts'}) to finish a Week. Each missed one costs a heart. Rest days are free.</li>
            </ul>
          </div>
        )}
        <button className="btn primary big" onClick={() => { app.clearLastResult(); onClose() }}>Continue</button>
      </div>
    </div>
  )
}
