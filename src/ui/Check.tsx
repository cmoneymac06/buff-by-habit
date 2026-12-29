import { useEffect, useState } from 'react'
import { CHECK_INTERVAL_DAYS } from '../domain/config'
import { historyOf, previousValue, restLeft, targetFor, testableMoves, warmupLeft } from '../domain/check'
import { exerciseById } from '../domain/exercises'
import { formatShort } from '../domain/dates'
import { formatClock, isComplete } from '../domain/timer'
import type { CheckResult } from '../domain/types'
import type { AppState } from '../state/useApp'
import { askNotifyPermission, celebrate, useDoneAlert, useWakeLock } from './feedback'

const unitLabel = (u: 'reps' | 'seconds') => (u === 'seconds' ? 'sec' : 'reps')
const weeks = CHECK_INTERVAL_DAYS / 7

/** Pick 2 to 4 moves, read the safety line, start. */
export function CheckStart({ app, onClose }: { app: AppState; onClose(): void }) {
  const [picked, setPicked] = useState<string[]>(app.checkMoves)
  const options = testableMoves(app.preferences?.equipment ?? [], app.preferences?.limitations ?? [])
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? p : [...p, id]))
  const minutes = app.evaluation.goal?.minutesPerWorkout ?? 20
  return (
    <div className="overlay">
      <div className="timer-body top" style={{ alignItems: 'stretch', textAlign: 'left', overflowY: 'auto' }}>
        <h2>Pick your moves</h2>
        <p className="muted">Choose 2 to 4. You'll do as many clean reps as you can of each. This counts as today's workout ({minutes} min).</p>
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
          <button className="btn primary" disabled={picked.length < 2} onClick={() => { askNotifyPermission(); void app.startCheck(picked).then(onClose) }}>Start test</button>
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
  const [value, setValue] = useState('')
  const index = run?.phase === 'test' ? run.index : -1
  const move = run ? run.moves[run.index] : undefined
  const prev = move ? previousValue(app.checkResults, move.exerciseId) : null

  useWakeLock(!!timer)
  useDoneAlert(timer)
  useEffect(() => {
    if (!timer) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [timer])
  // Each new test starts at what you did last time, or zero.
  useEffect(() => { if (index >= 0) setValue('') }, [index])

  const complete = !!timer && isComplete(timer, now)
  const { finishTimer } = app
  useEffect(() => {
    if (!complete) return
    void finishTimer(true).then((s) => { if (s) celebrate() })
  }, [complete, finishTimer])
  const rest = run?.phase === 'rest' ? restLeft(run, now) : -1
  const warm = run?.phase === 'warmup' ? warmupLeft(run, now) : -1
  const { checkNextTest, checkBeginTests } = app
  useEffect(() => { if (warm === 0) void checkBeginTests() }, [warm, checkBeginTests])
  useEffect(() => { if (rest === 0) void checkNextTest() }, [rest, checkNextTest])

  if (!timer || !run) return null
  const steps = run.moves.length + 2
  const stepNo = run.phase === 'warmup' ? 1 : run.phase === 'cooldown' ? steps : run.index + 2
  const nextMove = run.phase === 'rest' ? run.moves[run.index + 1] : undefined

  return (
    <div className="overlay">
      <div className="timer-body top check-body" style={{ alignItems: 'stretch', textAlign: 'center' }}>
        <div className="segbar" aria-hidden>{Array.from({ length: steps }, (_, i) => <i key={i} className={i < stepNo ? 'on' : ''} />)}</div>
        <p className="muted">Step {stepNo} of {steps}</p>

        {run.phase === 'warmup' && (
          <>
            <h2>Warm up</h2>
            <div className="streak-num" style={{ fontSize: 84 }} role="timer">{formatClock(Math.max(0, warm))}</div>
            <div className="card">Arm circles · Light jumping jacks · A few slow bodyweight squats<p className="hint">Easy pace. Your body needs this before max effort. The test starts when the clock hits zero.</p></div>
            <button className="btn" onClick={() => void app.checkBeginTests()}>I'm warm, skip</button>
          </>
        )}

        {run.phase === 'test' && move && (
          <>
            <p className="muted">Test {run.index + 1} of {run.moves.length}</p>
            <h2>{move.name}</h2>
            <div className="card">
              {move.unit === 'seconds'
                ? <>Hold as long as you can, <b>in one go</b>. The moment you stop or need a break, you're done.</>
                : <>Do as many as you can, <b>in one go with no stopping</b>. The moment you stop or need a break, you're done.</>}
              {exerciseById(move.exerciseId)?.tip && <p className="hint">{exerciseById(move.exerciseId)?.tip}</p>}
            </div>
            <label className="label" htmlFor="check-value">{move.unit === 'seconds' ? 'How many seconds did you hold?' : 'How many did you do?'}</label>
            {prev !== null && <p className="hint" style={{ margin: 0 }}>Last time: {prev}</p>}
            <input id="check-value" className="check-input" type="number" inputMode="numeric" min={0} placeholder="0" value={value} onChange={(e) => setValue(e.target.value)} />
            <button className="btn primary big" disabled={value === '' || Number(value) < 0} onClick={() => void app.checkLog(Number(value))}>{run.index >= run.moves.length - 1 ? 'Log it' : 'Log it, then rest'}</button>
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
            <div className="card">Chest stretch · Shoulder stretch · Slow walk<p className="hint">Your results are saved and today's workout is covered. Stretch as long as you like, then finish.</p></div>
            <button className="btn primary big" onClick={() => void app.finishTimer(true)}>Finish test</button>
          </>
        )}

        {run.phase !== 'cooldown' && <button className="btn ghost" onClick={() => setConfirmEnd(true)}>End test</button>}
        {confirmEnd && (
          <div className="card confirm">
            <p>If you end now, this test won't be saved and today won't count toward your streak.</p>
            <div className="row">
              <button className="btn" onClick={() => setConfirmEnd(false)}>Keep going</button>
              <button className="btn danger" onClick={() => void app.finishTimer(false).then(() => onClose())}>End test</button>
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
      <p className="hint">Next test in {weeks} weeks. Goal: {results.results.map((r) => `${r.name.toLowerCase()} ${targetFor(r.value)}`).join(' · ')}</p>
    </div>
  )
}

/** Home nudge: a question and an invitation, for the first check or a retest. */
export function CheckPrompt({ app, onStart }: { app: AppState; onStart(): void }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('streak.checkSnooze') === app.today } catch { return false } })
  if (!app.checkPrompt || hidden || app.timer) return null
  const first = app.checkStatus.kind === 'first'
  const lines = first
    ? ['Do as many clean reps as you can of a few moves', 'We save your numbers', `Retest in ${weeks} weeks and see your gains`]
    : [`It's been ${weeks} weeks`, 'Do the same moves again', 'See how much you improved']
  return (
    <section className="card next check-prompt">
      <h2>Benchmark Test</h2>
      <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <p className="hint">Counts as today's workout.</p>
      <button className="btn primary big" onClick={onStart}>Start Benchmark Test</button>
      <button className="btn ghost" onClick={() => { try { localStorage.setItem('streak.checkSnooze', app.today) } catch { /* ignore */ } setHidden(true) }}>Not today</button>
    </section>
  )
}

/** Goals tab card: results so far, and the way to start a check by hand (locked until it is time). */
export function CheckCard({ app, onStart }: { app: AppState; onStart(): void }) {
  const st = app.checkStatus
  const last = [...app.checkResults].sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt)).at(-1)
  return (
    <section className="card">
      <div className="week-head"><h2 style={{ margin: 0 }}>Benchmark Test</h2>{last && <span className="muted">{formatShort(last.dateKey)}</span>}</div>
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
        <p className="muted">Test how many you can do. Retest every {weeks} weeks and watch your numbers climb.</p>
      )}
      <button className="btn" onClick={onStart} disabled={st.kind === 'locked' || !!app.timer}>
        {st.kind === 'locked' ? `Retest on ${formatShort(st.availableOn)}` : st.kind === 'first' ? 'Start your first test' : 'Start Benchmark Test'}
      </button>
    </section>
  )
}
