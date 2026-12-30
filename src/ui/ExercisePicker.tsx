import { useMemo, useState } from 'react'
import { allExercises, equipmentLabel, FOCUS_LABEL, isWeighted, ladderOf, LIMITATION_LABEL, MUSCLE_LABEL, type Exercise } from '../domain/exercises'
import type { PrefsInput } from '../domain/generator'
import { suggestAdditions } from '../domain/splits'
import type { Focus } from '../domain/types'

const GROUPS: Focus[] = ['push', 'pull', 'legs', 'core', 'cardio']

const ladderText = (x: Exercise) => {
  const l = ladderOf(x.id)
  return l ? `Step ${l.index + 1} of ${l.steps.length}` : ''
}

/**
 * Pick an exercise for a day: a few suggestions first, then everything in the app.
 * Anything can be picked, including exercises that need equipment the user hasn't listed.
 */
export function ExercisePicker({ title, sources, prefs, taken, onPick, onCreate, onBack }: {
  title: string
  /** Muscle groups the day trains, for suggestions. null = all. */
  sources: readonly Focus[] | null
  prefs: PrefsInput
  /** Exercises already in the day. */
  taken: readonly string[]
  onPick(id: string): void
  onCreate(): void
  onBack(): void
}) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Focus | null>(null)
  const [showAll, setShowAll] = useState(false)
  const suggested = useMemo(() => suggestAdditions(sources, prefs, taken), [sources, prefs, taken])
  const q = query.trim().toLowerCase()
  const browsing = q.length > 0 || group !== null
  const tough = (x: Exercise) => x.stress.some((s) => prefs.limitations.includes(s))
  const matching = allExercises()
    .filter((x) => !taken.includes(x.id) && (!group || x.focus === group) && (!q || x.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name))
  const hidden = matching.filter(tough).length
  const list = showAll ? matching : matching.filter((x) => !tough(x))
  const missing = (x: Exercise) => x.equipment.filter((e) => !prefs.equipment.includes(e)).map(equipmentLabel)

  const row = (x: Exercise) => {
    const need = missing(x)
    return (
      <button key={x.id} className="ed-line" onClick={() => onPick(x.id)}>
        <span>{x.name}<br /><small className="muted">{[FOCUS_LABEL[x.focus], x.muscles.slice(0, 3).map((m) => MUSCLE_LABEL[m]).join(', '), isWeighted(x) ? 'Weights' : '', ladderText(x), x.stress.length ? `Tough on ${x.stress.map((s) => LIMITATION_LABEL[s].toLowerCase()).join(', ')}` : '', need.length > 0 ? `Needs ${need.join(', ')}` : ''].filter(Boolean).join(' · ')}</small></span>
        <b className="edit-cue">Add</b>
      </button>
    )
  }

  return (
    <div className="stack">
      <div className="week-head">
        <h3>{title}</h3>
        <button className="chip" onClick={onBack}>‹ Back</button>
      </div>
      {!browsing && suggested.length > 0 && (
        <>
          <span className="eyebrow">Suggested</span>
          {suggested.map(row)}
        </>
      )}
      <span className="eyebrow">{browsing ? 'Results' : 'All exercises'}</span>
      <input className="search" aria-label="Search exercises" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="chips">
        <button className={group === null ? 'chip on' : 'chip'} aria-pressed={group === null} onClick={() => setGroup(null)}>All</button>
        {GROUPS.map((g) => (
          <button key={g} className={group === g ? 'chip on' : 'chip'} aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>{FOCUS_LABEL[g]}</button>
        ))}
      </div>
      {list.length === 0 ? <p className="hint">Nothing matches. You can create it below.</p> : list.map(row)}
      {hidden > 0 && (
        <button className="btn ghost" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Hide the ones you go easy on' : `Show ${hidden} hidden (tough on ${prefs.limitations.map((l) => LIMITATION_LABEL[l].toLowerCase()).join(', ')})`}
        </button>
      )}
      <button className="btn" onClick={onCreate}>+ Create your own</button>
    </div>
  )
}
