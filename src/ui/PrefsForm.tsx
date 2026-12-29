import { useMemo, useState } from 'react'
import { allEquipment, allExercises, equipmentLabel, FOCUS_LABEL, LIMITATION_LABEL } from '../domain/exercises'
import { eligibleExercises, type PrefsInput } from '../domain/generator'
import type { Equipment, Level, Limitation, WeightUnit, WorkoutStyle } from '../domain/types'

const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'beginner', label: 'Beginner', hint: 'New or returning' },
  { id: 'intermediate', label: 'Intermediate', hint: 'Train sometimes' },
  { id: 'advanced', label: 'Advanced', hint: 'Train regularly' },
]

const STYLES: { id: WorkoutStyle; label: string; hint: string }[] = [
  { id: 'circuit', label: 'Circuit', hint: 'One set of each exercise, then repeat' },
  { id: 'straight', label: 'Straight sets', hint: 'All sets of one exercise, then the next' },
]

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

interface Props {
  title: string
  intro: string
  submitLabel: string
  initial?: PrefsInput
  onSubmit(p: PrefsInput): void | Promise<void>
  onSkip?(): void
  onCancel?(): void
}

const EQUIPMENT_GROUPS: ReadonlyArray<{ label: string; ids: string[] }> = [
  { label: 'Bars and bands', ids: ['pullup_bar', 'bands'] },
  { label: 'Free weights', ids: ['dumbbells', 'barbell', 'kettlebell'] },
  { label: 'Gym equipment', ids: ['bench', 'smith_machine', 'cables'] },
]

/** Every piece of equipment, sorted into groups. Ones the user added go under Other. */
function equipmentGroups() {
  const all = allEquipment()
  const used = new Set(EQUIPMENT_GROUPS.flatMap((g) => g.ids))
  const groups = EQUIPMENT_GROUPS.map((g) => ({ label: g.label, items: g.ids.filter((id) => all.includes(id)) }))
  const other = all.filter((q) => !used.has(q))
  return [...groups, ...(other.length ? [{ label: 'Other', items: other }] : [])].filter((g) => g.items.length)
}

/** Shortens a list for a summary line: first two, then "+N". */
const summarize = (xs: string[]) => (xs.length <= 3 ? xs.join(', ') : `${xs.slice(0, 2).join(', ')} +${xs.length - 2}`)

/** A group that opens on tap. Shows a one-line summary while closed, and only one is open at a time. */
function Section({ id, title, summary, openId, setOpenId, children }: { id: string; title: string; summary: string; openId: string | null; setOpenId(v: string | null): void; children: React.ReactNode }) {
  const open = openId === id
  return (
    <div className={open ? 'pref-section open' : 'pref-section'}>
      <button type="button" className="pref-head" aria-expanded={open} onClick={() => setOpenId(open ? null : id)}>
        <span className="pref-title">{title}</span>
        <span className="pref-summary">{open ? '' : summary}</span>
        <b aria-hidden>{open ? '⌃' : '⌄'}</b>
      </button>
      {open && <div className="pref-body">{children}</div>}
    </div>
  )
}

export function PrefsForm({ title, intro, submitLabel, initial, onSubmit, onSkip, onCancel }: Props) {
  const [equipment, setEquipment] = useState<Equipment[]>(initial?.equipment ?? [])
  const [level, setLevel] = useState<Level>(initial?.level ?? 'intermediate')
  const [style, setStyle] = useState<WorkoutStyle>(initial?.style ?? 'circuit')
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(initial?.weightUnit ?? 'lb')
  const [limitations, setLimitations] = useState<Limitation[]>(initial?.limitations ?? [])
  const [favorites, setFavorites] = useState<string[]>(initial?.favorites ?? [])
  const [avoid, setAvoid] = useState<string[]>(initial?.avoid ?? [])
  // One group open at a time. A first-time user starts on equipment; someone editing sees every group's summary.
  const [openId, setOpenId] = useState<string | null>(initial ? null : 'equipment')

  // What could be picked as a favorite: doable with this equipment/level/limits.
  const doable = useMemo(
    () => eligibleExercises({ equipment, level, limitations, favorites: [], avoid: [] }),
    [equipment, level, limitations],
  )
  // What could be avoided: anything doable with this equipment (ignores level/limits).
  const owned = useMemo(() => allExercises().filter((x) => x.equipment.every((q) => equipment.includes(q))), [equipment])

  const submit = () =>
    onSubmit({
      equipment,
      level,
      style,
      weightUnit,
      limitations,
      favorites: favorites.filter((id) => doable.some((x) => x.id === id) && !avoid.includes(id)),
      avoid: avoid.filter((id) => owned.some((x) => x.id === id)),
    })

  return (
    <div className="card form">
      <h2>{title}</h2>
      <p className="muted">{intro}</p>

      <Section id="equipment" title="Equipment" summary={summarize(['Bodyweight', ...equipment.map(equipmentLabel)])} openId={openId} setOpenId={setOpenId}>
        <div className="chips"><span className="chip fixed">Bodyweight (always)</span></div>
        {equipmentGroups().map((g) => (
          <div key={g.label} className="equip-group">
            <span className="sublabel">{g.label}</span>
            <div className="chips">
              {g.items.map((q) => (
                <button key={q} type="button" className={equipment.includes(q) ? 'chip on' : 'chip'} aria-pressed={equipment.includes(q)} onClick={() => setEquipment(toggle(equipment, q))}>
                  {equipmentLabel(q)}
                </button>
              ))}
            </div>
          </div>
        ))}
        {equipment.includes('bench') && !['dumbbells', 'barbell', 'smith_machine'].some((q) => equipment.includes(q)) && (
          <p className="hint">A bench needs weights to use. Add dumbbells, a barbell or a Smith machine.</p>
        )}
      </Section>

      <Section id="level" title="Fitness level" summary={LEVELS.find((l) => l.id === level)?.label ?? ''} openId={openId} setOpenId={setOpenId}>
        <div className="levels">
          {LEVELS.map((l) => (
            <button key={l.id} type="button" className={level === l.id ? 'level on' : 'level'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>
              <b>{l.label}</b>
              <small>{l.hint}</small>
            </button>
          ))}
        </div>
      </Section>

      <Section id="easy" title="Take it easy on" summary={limitations.length ? summarize(limitations.map((l) => LIMITATION_LABEL[l])) : 'Nothing'} openId={openId} setOpenId={setOpenId}>
        <div className="chips">
          {(Object.keys(LIMITATION_LABEL) as Limitation[]).map((l) => (
            <button key={l} type="button" className={limitations.includes(l) ? 'chip on' : 'chip'} aria-pressed={limitations.includes(l)} onClick={() => setLimitations(toggle(limitations, l))}>
              {LIMITATION_LABEL[l]}
            </button>
          ))}
        </div>
        <p className="hint">Exercises that load these joints are left out.</p>
      </Section>

      <Section id="style" title="Workout style and units" summary={`${STYLES.find((o) => o.id === style)?.label} · ${weightUnit}`} openId={openId} setOpenId={setOpenId}>
        <div className="levels two">
          {STYLES.map((o) => (
            <button key={o.id} type="button" className={style === o.id ? 'level on' : 'level'} aria-pressed={style === o.id} onClick={() => setStyle(o.id)}>
              <b>{o.label}</b>
              <small>{o.hint}</small>
            </button>
          ))}
        </div>
        <span className="sublabel">Weight unit</span>
        <div className="seg-toggle" role="group" aria-label="Weight unit">
          <button type="button" className={weightUnit === 'lb' ? 'on' : ''} onClick={() => setWeightUnit('lb')}>lb</button>
          <button type="button" className={weightUnit === 'kg' ? 'on' : ''} onClick={() => setWeightUnit('kg')}>kg</button>
        </div>
      </Section>

      <Section id="likes" title="Favorite exercises" summary={favorites.length ? `${favorites.length} picked` : 'None'} openId={openId} setOpenId={setOpenId}>
        <div className="chips">
          {doable.map((x) => (
            <button key={x.id} type="button" className={favorites.includes(x.id) ? 'chip on' : 'chip'} aria-pressed={favorites.includes(x.id)}
              onClick={() => { setFavorites(toggle(favorites, x.id)); setAvoid(avoid.filter((a) => a !== x.id)) }}>
              {x.name}
            </button>
          ))}
        </div>
        <p className="hint">Favorites are picked first when building your plan.</p>
      </Section>

      <Section id="never" title="Never include" summary={avoid.length ? `${avoid.length} left out` : 'None'} openId={openId} setOpenId={setOpenId}>
        <div className="chips">
          {owned.map((x) => (
            <button key={x.id} type="button" className={avoid.includes(x.id) ? 'chip bad-on' : 'chip'} aria-pressed={avoid.includes(x.id)}
              onClick={() => { setAvoid(toggle(avoid, x.id)); setFavorites(favorites.filter((f) => f !== x.id)) }}>
              {x.name} <small>{FOCUS_LABEL[x.focus]}</small>
            </button>
          ))}
        </div>
      </Section>

      <div className="row">
        {onCancel && <button className="btn ghost" onClick={onCancel}>Cancel</button>}
        {onSkip && <button className="btn ghost" onClick={onSkip}>Skip. I'll just use the timer</button>}
        <button className="btn primary" onClick={() => void submit()}>{submitLabel}</button>
      </div>
    </div>
  )
}
