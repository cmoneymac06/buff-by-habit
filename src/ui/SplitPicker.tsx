import { useState } from 'react'
import { FOCUS_LABEL } from '../domain/exercises'
import { BUILT_IN_SPLITS, frequencyLine, pullWithoutBar, recommendedSplit } from '../domain/splits'
import type { DayFocus } from '../domain/types'
import type { AppState } from '../state/useApp'

type Ref = { kind: 'builtin'; id: string } | { kind: 'saved'; splitId: string }

function Chips({ days }: { days: DayFocus[] }) {
  return (
    <p className="hint" style={{ margin: '4px 0' }}>
      {days.map((f, i) => <span key={i} className="badge" style={{ marginRight: 4, background: '#ffffff1a', color: 'inherit' }}>{FOCUS_LABEL[f]}</span>)}
    </p>
  )
}

export function SplitPicker({ app, onClose }: { app: AppState; onClose(): void }) {
  const { plan, preferences, savedSplits } = app
  const [confirm, setConfirm] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [saveName, setSaveName] = useState('')
  const [saved, setSaved] = useState(false)
  const basis = plan?.basis ?? { minutes: 20, daysPerWeek: 4 }
  const days = basis.daysPerWeek
  const equipment = preferences?.equipment ?? []
  const recommended = recommendedSplit(days).id

  const choose = async (ref: Ref) => {
    await app.switchSplit(ref)
    onClose()
  }

  const renderConfirm = (key: string, ref: Ref) =>
    confirm === key && (
      <div className="confirm">
        <p>This replaces your current plan{plan?.source === 'edited' ? ' and the changes you made to it' : ''}. Save it below first if you want to keep it.</p>
        <div className="row">
          <button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button>
          <button className="btn danger" onClick={() => void choose(ref)}>Use it</button>
        </div>
      </div>
    )

  return (
    <div className="stack">
      <div className="card">
        <div className="week-head">
          <h3>Choose a split</h3>
          <button className="link" onClick={onClose}>‹ Back</button>
        </div>
        <p className="hint" style={{ marginTop: 6 }}>Sized for {days} {days === 1 ? 'day' : 'days'} a week. Each muscle group is shown with how often it's trained.</p>
      </div>

      {BUILT_IN_SPLITS.map((s) => {
        const cycle = s.cycle(days)
        const current = plan?.splitId === s.id
        return (
          <section key={s.id} className={current ? 'card next' : 'card'}>
            <div className="week-head">
              <h3>{s.name}</h3>
              {current ? <span className="badge">Current</span> : s.id === recommended ? <span className="badge gold">Suggested</span> : <span className="muted">{s.suits}</span>}
            </div>
            <p className="hint" style={{ margin: '0 0 4px' }}>{s.blurb}</p>
            <Chips days={cycle.length > 6 ? cycle.slice(0, 6) : cycle} />
            <p className="hint" style={{ margin: 0 }}>{frequencyLine(cycle, days)} per week</p>
            {pullWithoutBar(cycle, equipment) && (
              <p className="hint" style={{ margin: '6px 0 0' }}>No pull-up bar: pull days use table rows and similar. A doorway bar unlocks pull-ups.</p>
            )}
            {!current && <div className="row"><button className="btn" onClick={() => setConfirm(s.id)}>Use this</button></div>}
            {renderConfirm(s.id, { kind: 'builtin', id: s.id })}
          </section>
        )
      })}

      {savedSplits.length > 0 && <h3 style={{ margin: '8px 4px 0' }}>Yours</h3>}
      {savedSplits.map((s) => {
        const cycle = s.days.map((d) => d.focus)
        const current = plan?.splitId === s.splitId
        return (
          <section key={s.splitId} className={current ? 'card next' : 'card'}>
            <div className="week-head">
              <h3>{s.name}</h3>
              {current ? <span className="badge">Current</span> : <span className="muted">{s.days.length} days</span>}
            </div>
            <Chips days={cycle} />
            <p className="hint" style={{ margin: 0 }}>{frequencyLine(cycle, days)} per week</p>
            {pullWithoutBar(cycle, equipment) && (
              <p className="hint" style={{ margin: '6px 0 0' }}>No pull-up bar: pull days use table rows and similar.</p>
            )}
            {renaming === s.splitId ? (
              <div className="row">
                <input aria-label="Split name" value={renameText} maxLength={40} onChange={(e) => setRenameText(e.target.value)} />
                <button className="btn primary" disabled={!renameText.trim()} onClick={async () => { await app.renameSavedSplit(s.splitId, renameText); setRenaming(null) }}>Save</button>
              </div>
            ) : (
              <div className="row">
                {!current && <button className="btn" onClick={() => setConfirm(s.splitId)}>Use this</button>}
                <button className="btn ghost" onClick={() => { setRenaming(s.splitId); setRenameText(s.name) }}>Rename</button>
                <button className="btn ghost" onClick={() => setConfirm(`del:${s.splitId}`)}>Delete</button>
              </div>
            )}
            {renderConfirm(s.splitId, { kind: 'saved', splitId: s.splitId })}
            {confirm === `del:${s.splitId}` && (
              <div className="confirm">
                <p>Delete "{s.name}"? Your current plan isn't affected.</p>
                <div className="row">
                  <button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button>
                  <button className="btn danger" onClick={async () => { await app.deleteSavedSplit(s.splitId); setConfirm(null) }}>Delete</button>
                </div>
              </div>
            )}
          </section>
        )
      })}

      {plan && (
        <div className="card">
          <h3>Save your current plan</h3>
          <p className="hint" style={{ marginTop: 6 }}>Keeps the days, order and exercises as they are now, so you can come back to it.</p>
          <div className="row">
            <input aria-label="Name for this split" placeholder="Name it, e.g. Pull-up focus" value={saveName} maxLength={40} onChange={(e) => { setSaveName(e.target.value); setSaved(false) }} />
            <button className="btn primary" disabled={!saveName.trim()} onClick={async () => { await app.saveCurrentAsSplit(saveName); setSaveName(''); setSaved(true) }}>Save</button>
          </div>
          {saved && <p className="hint">Saved. It's in the list above under "Yours".</p>}
        </div>
      )}
    </div>
  )
}
