import { useState } from 'react'
import { allEquipment, allExercises, equipmentLabel, FOCUS_LABEL } from '../domain/exercises'
import type { Focus } from '../domain/types'
import type { NewExercise } from '../state/useApp'

const FOCUSES: Focus[] = ['push', 'pull', 'legs', 'core']
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
const WEIGHTY = ['dumbbells', 'barbell', 'smith_machine', 'kettlebell', 'cables']

/** Four questions: name, muscle group, equipment, and whether it uses weight. */
export function ExerciseForm({ onSave, onCancel }: { onSave(x: NewExercise): void | Promise<void>; onCancel(): void }) {
  const [name, setName] = useState('')
  const [focus, setFocus] = useState<Focus>('push')
  const [equipment, setEquipment] = useState<string[]>([])
  const [newEquipment, setNewEquipment] = useState<string[]>([])
  const [typing, setTyping] = useState('')
  const [unit, setUnit] = useState<'reps' | 'seconds'>('reps')
  const [weighted, setWeighted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  // Until the user decides, weight is on when the equipment is the kind you load.
  const autoWeighted = equipment.some((q) => WEIGHTY.includes(q))
  const usesWeight = weighted ?? autoWeighted
  const duplicate = allExercises().some((x) => x.name.toLowerCase() === name.trim().toLowerCase())
  const canSave = name.trim().length > 0 && !duplicate && !busy

  const addTyped = () => {
    const t = typing.trim()
    if (t && !newEquipment.some((x) => x.toLowerCase() === t.toLowerCase())) setNewEquipment([...newEquipment, t])
    setTyping('')
  }

  return (
    <div className="card form">
      <h2>New exercise</h2>

      <span className="label">Name</span>
      <input aria-label="Exercise name" value={name} maxLength={40} placeholder="e.g. Incline press" onChange={(e) => setName(e.target.value)} />
      {duplicate && <p className="hint" style={{ color: 'var(--bad)' }}>You already have one with that name.</p>}

      <span className="label">Muscle group</span>
      <div className="chips">
        {FOCUSES.map((f) => (
          <button key={f} type="button" className={focus === f ? 'chip on' : 'chip'} aria-pressed={focus === f} onClick={() => setFocus(f)}>{FOCUS_LABEL[f]}</button>
        ))}
      </div>

      <span className="label">Equipment it needs</span>
      <div className="chips">
        <button type="button" className={equipment.length + newEquipment.length === 0 ? 'chip on' : 'chip'}
          onClick={() => { setEquipment([]); setNewEquipment([]) }}>None</button>
        {allEquipment().map((q) => (
          <button key={q} type="button" className={equipment.includes(q) ? 'chip on' : 'chip'} aria-pressed={equipment.includes(q)} onClick={() => setEquipment(toggle(equipment, q))}>{equipmentLabel(q)}</button>
        ))}
        {newEquipment.map((q) => (
          <button key={q} type="button" className="chip on" aria-pressed onClick={() => setNewEquipment(newEquipment.filter((x) => x !== q))}>{q} ✕</button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <input aria-label="Something else" value={typing} maxLength={30} placeholder="Something else…" onChange={(e) => setTyping(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped() } }} />
        <button type="button" className="btn" disabled={!typing.trim()} onClick={addTyped}>Add</button>
      </div>

      <span className="label">Counted in</span>
      <div className="seg-toggle" role="group" aria-label="Counted in">
        <button type="button" className={unit === 'reps' ? 'on' : ''} onClick={() => setUnit('reps')}>Reps</button>
        <button type="button" className={unit === 'seconds' ? 'on' : ''} onClick={() => setUnit('seconds')}>Seconds</button>
      </div>

      <span className="label">Track weight?</span>
      <div className="seg-toggle" role="group" aria-label="Track weight">
        <button type="button" className={usesWeight ? 'on' : ''} onClick={() => setWeighted(true)}>Yes</button>
        <button type="button" className={!usesWeight ? 'on' : ''} onClick={() => setWeighted(false)}>No</button>
      </div>

      <div className="row">
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!canSave}
          onClick={async () => { setBusy(true); await onSave({ name, focus, equipment, newEquipment, unit, weighted: usesWeight }) }}>Save exercise</button>
      </div>
    </div>
  )
}
