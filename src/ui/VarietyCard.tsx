import { useState } from 'react'
import { exerciseById, FOCUS_LABEL } from '../domain/exercises'
import type { AppState } from '../state/useApp'

/** Offers to keep workouts fresh: an easy week, or new exercises. Always optional. */
export function VarietyCard({ app }: { app: AppState }) {
  const { easyWeek, easyOffer, swapOffer } = app.variety
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    try { await f() } finally { setBusy(false) }
  }

  if (easyWeek) {
    return (
      <div className="card note">
        <span className="eyebrow">Easy week</span>
        <p style={{ margin: '4px 0 0' }}>About 30% fewer reps and lighter weights, same time. Back to normal next Monday. Your streak counts as usual.</p>
      </div>
    )
  }
  if (easyOffer) {
    return (
      <div className="card note">
        <span className="eyebrow">Take an easy week?</span>
        <p style={{ margin: '4px 0 0' }}>You've trained for a while. A lighter week helps you recover and come back stronger. Same days, same time. Your streak counts as usual.</p>
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => void run(() => app.answerEasyWeek(false))}>Not now</button>
          <button className="btn primary" disabled={busy} onClick={() => void run(() => app.answerEasyWeek(true))}>Start easy week</button>
        </div>
      </div>
    )
  }
  if (swapOffer) {
    return (
      <div className="card note">
        <span className="eyebrow">Fresh exercises</span>
        <p style={{ margin: '4px 0 0' }}>It's been a while. Swapping a few exercises keeps your body adapting. Exercises you've added weight to stay put.</p>
        <ul className="list">
          {swapOffer.days.flatMap((d) =>
            d.swaps.map((s) => (
              <li key={`${d.dayId}-${s.index}`}>
                <span>{exerciseById(s.from.exerciseId)?.name} → {exerciseById(s.to.exerciseId)?.name}</span>
                <span className="muted">{FOCUS_LABEL[d.focus]}</span>
              </li>
            )),
          )}
        </ul>
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => void run(() => app.answerSwaps(false))}>Keep mine</button>
          <button className="btn primary" disabled={busy} onClick={() => void run(() => app.answerSwaps(true))}>Swap them in</button>
        </div>
      </div>
    )
  }
  return null
}
