import { describe, expect, it } from 'vitest'
import { ALL_FOCUS, exerciseById, HARDER_VERSION, LADDERS, LIBRARY } from './exercises'
import { generateDay } from './generator'

const prefs = { equipment: ['pullup_bar', 'bands', 'dumbbells', 'bench', 'barbell', 'smith_machine', 'kettlebell', 'cables'], level: 'intermediate' as const, limitations: [], favorites: [], avoid: [], style: 'straight' as const, weightUnit: 'lb' as const }

describe('exercise library', () => {
  it('is slim, with bodyweight options for every day type', () => {
    expect(LIBRARY.length).toBeLessThanOrEqual(40)
    for (const f of ALL_FOCUS) expect(LIBRARY.some((x) => x.focus === f && x.equipment.length === 0)).toBe(true)
  })
  it('gives every exercise muscles, and ladders only name real exercises', () => {
    for (const x of LIBRARY) expect(x.muscles.length).toBeGreaterThan(0)
    for (const l of LADDERS) for (const id of l) expect(LIBRARY.some((x) => x.id === id)).toBe(true)
  })
  it('still resolves exercises that were removed, so old plans keep their names', () => {
    expect(exerciseById('knee_pushup')?.name).toBeTruthy()
    expect(HARDER_VERSION.pushup).toBe('diamond_pushup')
  })
  it('builds a cardio day from cardio exercises only', () => {
    const d = generateDay('cardio', prefs, 20, 0, () => 'x')
    expect(d.focus).toBe('cardio')
    expect(d.exercises.every((p) => exerciseById(p.exerciseId)?.focus === 'cardio')).toBe(true)
  })
})
