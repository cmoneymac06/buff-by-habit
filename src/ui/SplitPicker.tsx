import { useState } from 'react'
import { FOCUS_LABEL } from '../domain/exercises'
import { BUILT_IN_SPLITS, recommendedSplit } from '../domain/splits'
import type { DayFocus } from '../domain/types'
import type { AppState } from '../state/useApp'

type Ref = Parameters<AppState['switchSplit']>[0]

function Chips({ days }: { days: DayFocus[] }) {
  if (days.length > 1 && days.every((f) => f === days[0])) return <span className="chips"><span className="chip">{days.length} days a week</span></span>
  return <span className="chips">{days.map((f, i) => <span key={i} className="chip">{FOCUS_LABEL[f]}</span>)}</span>
}

export function SplitPicker({ app, onClose }: { app: AppState; onClose(): void }) {
  const { plan, preferences, savedSplits } = app
  const [pending, setPending] = useState<string | null>(null)
  const [managing, setManaging] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveName, setSaveName] = useState('')
  const days = plan?.basis.daysPerWeek ?? 4
  const suggested = recommendedSplit(days).id
  const isCustom = plan?.splitId === 'custom'
  const showBarNote = !(preferences?.equipment ?? []).includes('pullup_bar')

  const choose = async (ref: Ref) => {
    await app.switchSplit(ref)
    onClose()
  }

  const option = (key: string, name: string, cycle: DayFocus[] | null, ref: Ref, current: boolean, tag?: string, extra?: React.ReactNode, blurb?: string) => (
    <div key={key} className={current ? 'opt current' : 'opt'}>
      <button className="opt-main" disabled={current} onClick={() => setPending(pending === key ? null : key)}>
        <span className="opt-name">{name}{tag && <small className="badge gold">{tag}</small>}{current && <small className="badge">Current</small>}</span>
        {blurb && <small className="muted">{blurb}</small>}
        {cycle && <Chips days={cycle} />}
      </button>
      {extra}
      {pending === key && (
        <div className="confirm">
          <p>{ref.kind === 'custom' ? 'Keep your current days and edit them yourself?' : 'This replaces your current plan.'}</p>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn ghost" onClick={() => setPending(null)}>Cancel</button>
            <button className="btn primary" onClick={() => void choose(ref)}>{ref.kind === 'custom' ? 'Go custom' : 'Switch'}</button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="stack">
      <div className="picker-head">
        <button className="btn ghost" onClick={onClose}>‹ Back</button>
        <h2>Choose a rotation</h2>
      </div>

      {BUILT_IN_SPLITS.map((s) =>
        option(s.id, s.name, s.cycle(days), { kind: 'builtin', id: s.id }, plan?.splitId === s.id, s.id === suggested ? 'Suggested' : undefined, undefined, s.blurb),
      )}

      {savedSplits.map((s) => {
        const cycle = s.days.map((d) => d.focus)
        const open = managing === s.splitId
        const manage = (
          <>
            <button className="opt-more" aria-label={`Manage ${s.name}`} onClick={() => { setManaging(open ? null : s.splitId); setRenameText(s.name); setConfirmDelete(false) }}>•••</button>
            {open && (
              <div className="confirm">
                <div className="row" style={{ marginTop: 0 }}>
                  <input aria-label="Split name" value={renameText} maxLength={40} onChange={(e) => setRenameText(e.target.value)} />
                  <button className="btn primary" disabled={!renameText.trim()} onClick={async () => { await app.renameSavedSplit(s.splitId, renameText); setManaging(null) }}>Rename</button>
                </div>
                {confirmDelete ? (
                  <div className="row"><button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep</button><button className="btn danger" onClick={async () => { await app.deleteSavedSplit(s.splitId); setManaging(null) }}>Delete</button></div>
                ) : (
                  <div className="row"><button className="btn ghost" onClick={() => setConfirmDelete(true)}>Delete</button></div>
                )}
              </div>
            )}
          </>
        )
        return option(s.splitId, s.name, cycle, { kind: 'saved', splitId: s.splitId }, plan?.splitId === s.splitId, undefined, manage)
      })}

      {option('custom', 'Custom', null, { kind: 'custom' }, isCustom, undefined, <span className="opt-sub">Build your own: add, remove and reorder days</span>)}

      {showBarNote && <p className="hint center">No pull-up bar set, so pull days use rows and similar moves.</p>}

      {plan && (
        saving ? (
          <div className="card">
            <p className="hint" style={{ margin: '0 0 8px' }}>Save your current plan so you can switch back to it later.</p>
            <div className="row" style={{ marginTop: 0 }}>
              <input aria-label="Name for this split" placeholder="Name it" value={saveName} maxLength={40} autoFocus onChange={(e) => setSaveName(e.target.value)} />
              <button className="btn primary" disabled={!saveName.trim()} onClick={async () => { await app.saveCurrentAsSplit(saveName); setSaveName(''); setSaving(false) }}>Save</button>
            </div>
          </div>
        ) : (
          <button className="btn" onClick={() => setSaving(true)}>Save current plan as…</button>
        )
      )}
    </div>
  )
}
