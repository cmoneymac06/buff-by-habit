import { useEffect, useState } from 'react'
import { CHECK_INTERVAL_DAYS } from '../domain/config'
import { historyOf, previousValue, restLeft, targetFor, testableMoves } from '../domain/check'
import { exerciseById } from '../domain/exercises'
import { formatShort } from '../domain/dates'
import { formatClock, isComplete, remainingSeconds } from '../domain/timer'
import type { CheckResult } from '../domain/types'
import type { AppState } from '../state/useApp'
import { celebrate, useWakeLock } from './feedback'

const unitLabel = (u: 'reps' | 'seconds') => (u === 'seconds' ? 'sec' : 'reps')
const weeks = CHECK_INTERVAL_DAYS / 7

/** Pick 2 to 4 moves, read the safety line, start. */
export function CheckStart({ app, onClose }: { app: AppState; onClose(): void }) {
  const [picked, setPicked] = useState<string[]>(app.checkMoves)
  const options = testableMoves(app.preferences?.equipment ?? [])
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? p : [...p, id]))
  const minutes = app.evaluation.goal?.minutesPerWorkout ?? 20
  return (
    <div className="overlay">
      <div className="timer-body top" style={{ alignItems: 'stretch', textAlign: 'left', overflowY: 'auto' }}>
        <h2>Your fitness check</h2>
        <p className="muted">Pick 2 to 4 moves. You'll do as many clean reps as you can of each. Your {minutes}-minute workout for today is this check: warm-up, tests, cool-down.</p>
        <div className="stack">
          {options.map((id) => {
            const ex = exerciseById(id)
            const on = picked.includes(id)
            return (
              <button key={id} className={on ? 'opt current' : 'opt'} onClick={() => toggle(id)} aria-pressed={on}>
                <span className="opt-name">{ex?.name}{ex?.unit === 'seconds' && <small className="badge">Timed hold</small>}{on && <small className="badge">✓</small>}</span>
              </button>
            )
          })}
        </div>
        <p className="hint">Skip this if you're sore, sick or in pain. Stop any time something hurts. Stop a move when your form breaks, not when you collapse.</p>
        <div className="row">
          <button className="btn ghost" onClick={onClose}>Not now</button>
          <button className="btn primary" disabled={picked.length < 2} onClick={() => void app.startCheck(picked).then(onClose)}>Start check</button>
        </div>
      </div>
    </div>
  )
}

/** The check in progress, shown in place of the normal timer. */
export function CheckScreen({ app, onClose }: { app: AppState; onClose(): void }) {
  const timer = app.timer
  const run = timer?.check
  const [now, setNow] = useState(() => Date.now())
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [value, setValue] = useState(0)
  const index = run?.phase === 'test' ? run.index : -1
  const move = run ? run.moves[run.index] : undefined
  const prev = move ? previousValue(app.checkResults, move.exerciseId) : null

  useWakeLock(!!timer)
  useEffect(() => {
    if (!timer) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [timer])
  // Each new test starts at what you did last time, or zero.
  useEffect(() => { if (index >= 0) setValue(prev ?? 0) }, [index]) // eslint-disable-line react-hooks/exhaustive-deps

  const complete = !!timer && isComplete(timer, now)
  const { finishTimer } = app
  useEffect(() => {
    if (!complete) return
    void finishTimer(true).then((s) => { if (s) celebrate() })
  }, [complete, finishTimer])
  const rest = run?.phase === 'rest' ? restLeft(run, now) : -1
  const { checkNextTest } = app
  useEffect(() => { if (rest === 0) void checkNextTest() }, [rest, checkNextTest])

  if (!timer || !run) return null
  const steps = run.moves.length + 2
  const stepNo = run.phase === 'warmup' ? 1 : run.phase === 'cooldown' ? steps : run.index + 2
  const stepSize = move?.unit === 'seconds' ? [1, 5] : [1, 5]
  const nextMove = run.phase === 'rest' ? run.moves[run.index + 1] : undefined

  return (
    <div className="overlay">
      <div className="timer-body top" style={{ alignItems: 'stretch', textAlign: 'center' }}>
        <div className="segbar" aria-hidden>{Array.from({ length: steps }, (_, i) => <i key={i} className={i < stepNo ? 'on' : ''} />)}</div>
        <p className="muted">Step {stepNo} of {steps} · {formatClock(remainingSeconds(timer, now))} left</p>

        {run.phase === 'warmup' && (
          <>
            <h2>Warm up</h2>
            <div className="card">Arm circles · Light jumping jacks · A few slow bodyweight squats<p className="hint">Easy pace for a few minutes. Your body needs this before max effort.</p></div>
            <button className="btn primary big" onClick={() => void app.checkBeginTests()}>I'm warmed up</button>
          </>
        )}

        {run.phase === 'test' && move && (
          <>
            <p className="muted">Test {run.index + 1} of {run.moves.length}</p>
            <h2>{move.name}</h2>
            <div className="card">{move.unit === 'seconds' ? 'Hold as long as you can with good form.' : 'Do as many clean reps as you can.'} <b>Stop when your form breaks.</b>{exerciseById(move.exerciseId)?.tip && <p className="hint">{exerciseById(move.exerciseId)?.tip}</p>}</div>
            {prev !== null && <p className="hint">Last time: {prev} {unitLabel(move.unit)}</p>}
            <div className="streak-num" style={{ fontSize: 84 }} aria-live="polite">{value}</div>
            <p className="muted">{unitLabel(move.unit)}</p>
            <div className="row" style={{ marginTop: 0 }}>
              <button className="btn" aria-label="Minus one" onClick={() => setValue((v) => Math.max(0, v - 1))}>−1</button>
              <button className="btn" onClick={() => setValue((v) => v + stepSize[0])}>+{stepSize[0]}</button>
              <button className="btn" onClick={() => setValue((v) => v + stepSize[1])}>+{stepSize[1]}</button>
            </div>
            <button className="btn primary big" onClick={() => void app.checkLog(value)}>{run.index >= run.moves.length - 1 ? 'Log it' : 'Log it, then rest'}</button>
          </>
        )}

        {run.phase === 'rest' && (
          <>
            <h2>Rest</h2>
            <div className="streak-num" style={{ fontSize: 84 }}>{formatClock(Math.max(0, rest))}</div>
            <p className="muted">Next: {nextMove?.name}</p>
            <button className="btn" onClick={() => void app.checkNextTest()}>Skip rest</button>
          </>
        )}

        {run.phase === 'cooldown' && (
          <>
            <h2>Cool down</h2>
            <div className="card">Chest stretch · Shoulder stretch · Slow walk<p className="hint">No more hard sets today. When the clock ends, this counts as today's workout.</p></div>
            <div className="streak-num" style={{ fontSize: 64 }}>{formatClock(remainingSeconds(timer, now))}</div>
          </>
        )}

        <button className="btn ghost" onClick={() => setConfirmEnd(true)}>End check</button>
        {confirmEnd && (
          <div className="card confirm">
            <p>{run.phase === 'cooldown' ? 'Your results are saved. Ending early means today won\'t count toward your streak.' : 'Ending early won\'t count toward your streak, and this check won\'t be saved.'}</p>
            <div className="row">
              <button className="btn" onClick={() => setConfirmEnd(false)}>Keep going</button>
              <button className="btn danger" onClick={() => void app.finishTimer(false).then(() => onClose())}>End check</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Before and after for one finished check. */
export function CheckResults({ results, all }: { results: CheckResult; all: CheckResult[] }) {
  return (
    <div className="card" style={{ width: '100%', textAlign: 'left', marginBottom: 12 }}>
      {results.results.map((r) => {
        const prev = previousValue(all, r.exerciseId, results.sessionId)
        const diff = prev === null ? null : r.value - prev
        return (
          <div key={r.exerciseId} className="cmp">
            <span>{r.name}</span>
            <span>{prev !== null && <span className="muted">{prev} → </span>}<b>{r.value}</b> <small className="muted">{unitLabel(r.unit)}</small>{diff !== null && <b className={diff > 0 ? 'up' : 'muted'}> {diff > 0 ? `+${diff}` : diff === 0 ? 'same' : diff}</b>}</span>
          </div>
        )
      })}
      <p className="hint">Next check in {weeks} weeks. Goal: {results.results.map((r) => `${r.name.toLowerCase()} ${targetFor(r.value)}`).join(' · ')}</p>
    </div>
  )
}

/** Home nudge: ready for a check (first one, or time to retest). */
export function CheckPrompt({ app, onStart }: { app: AppState; onStart(): void }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('streak.checkSnooze') === app.today } catch { return false } })
  if (!app.checkPrompt || hidden || app.timer) return null
  const first = app.checkStatus.kind === 'first'
  return (
    <section className="card next">
      <h3>Fitness check ready</h3>
      <p className="muted" style={{ margin: '4px 0 10px' }}>{first ? 'See where you start, so you can watch yourself improve.' : `It's been ${weeks} weeks. See how far you've come.`} About {app.evaluation.goal?.minutesPerWorkout ?? 20} min.</p>
      <div className="row" style={{ marginTop: 0 }}>
        <button className="btn ghost" onClick={() => { try { localStorage.setItem('streak.checkSnooze', app.today) } catch { /* ignore */ } setHidden(true) }}>Later</button>
        <button className="btn primary" onClick={onStart}>Start fitness check</button>
      </div>
    </section>
  )
}

/** Goals tab card: results so far, and the way to start a check by hand (locked until it is time). */
export function CheckCard({ app, onStart }: { app: AppState; onStart(): void }) {
  const st = app.checkStatus
  const last = [...app.checkResults].sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt)).at(-1)
  return (
    <section className="card">
      <div className="week-head"><h3>Fitness check</h3>{last && <span className="muted">{formatShort(last.dateKey)}</span>}</div>
      {last ? (
        <>
          {last.results.map((r) => {
            const hist = historyOf(app.checkResults, r.exerciseId)
            return (
              <div key={r.exerciseId} className="cmp">
                <span>{r.name}</span>
                <span><b>{r.value}</b> <small className="muted">{unitLabel(r.unit)}</small>{hist.length > 1 && <small className="muted"> · from {hist[0]}</small>}</span>
              </div>
            )
          })}
        </>
      ) : (
        <p className="hint">Test how many you can do, then retest every {weeks} weeks to see your progress.</p>
      )}
      <button className="btn" onClick={onStart} disabled={st.kind === 'locked' || !!app.timer}>
        {st.kind === 'locked' ? `Next check in ${st.daysLeft} ${st.daysLeft === 1 ? 'day' : 'days'}` : st.kind === 'first' ? 'Start your first check' : 'Start fitness check'}
      </button>
    </section>
  )
}
