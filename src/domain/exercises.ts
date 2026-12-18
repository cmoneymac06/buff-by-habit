import type { Equipment, Focus, Limitation } from './types'

export interface Exercise {
  id: string
  name: string
  focus: Focus
  /** All of these must be owned. Empty = bodyweight. */
  equipment: Equipment[]
  /** 1 easy · 2 medium · 3 hard. */
  difficulty: 1 | 2 | 3
  /** Joints this stresses; avoided when the user lists the limitation. */
  stress: Limitation[]
  unit: 'reps' | 'seconds'
  /** Starting target per set for [beginner, intermediate, advanced]. */
  baseReps: [number, number, number]
  /** Progression cap before another set is added. */
  maxReps: number
  secPerRep: number
  tip?: string
}

const e = (
  id: string, name: string, focus: Focus, difficulty: 1 | 2 | 3, baseReps: [number, number, number], maxReps: number,
  opts: { equipment?: Equipment[]; stress?: Limitation[]; unit?: 'reps' | 'seconds'; secPerRep?: number; tip?: string } = {},
): Exercise => ({
  id, name, focus, difficulty, baseReps, maxReps,
  equipment: opts.equipment ?? [], stress: opts.stress ?? [], unit: opts.unit ?? 'reps',
  secPerRep: opts.secPerRep ?? 3, tip: opts.tip,
})

/**
 * Every focus keeps at least one bodyweight, no-stress option so a plan can
 * always be generated, whatever the user's equipment or limitations.
 */
export const LIBRARY: readonly Exercise[] = [
  // Push
  e('wall_pushup', 'Wall pushups', 'push', 1, [12, 18, 25], 40, { tip: 'Hands on a wall, body in a straight line.' }),
  e('incline_pushup', 'Incline pushups', 'push', 1, [8, 12, 18], 30, { stress: ['wrists'], tip: 'Hands on a sturdy table or counter.' }),
  e('knee_pushup', 'Knee pushups', 'push', 1, [6, 10, 15], 25, { stress: ['wrists'] }),
  e('pushup', 'Pushups', 'push', 2, [8, 12, 20], 40, { stress: ['wrists', 'shoulders'] }),
  e('bench_dip', 'Chair dips', 'push', 2, [8, 12, 15], 25, { stress: ['wrists', 'shoulders'] }),
  e('diamond_pushup', 'Diamond pushups', 'push', 3, [5, 8, 12], 25, { stress: ['wrists', 'shoulders'] }),
  e('pike_pushup', 'Pike pushups', 'push', 3, [5, 8, 12], 20, { stress: ['wrists', 'shoulders'] }),
  e('db_floor_press', 'Dumbbell floor press', 'push', 2, [8, 10, 12], 20, { equipment: ['dumbbells'], stress: ['shoulders'] }),
  e('band_chest_press', 'Band chest press', 'push', 1, [10, 12, 15], 25, { equipment: ['bands'], stress: ['shoulders'] }),
  // Legs
  e('glute_bridge', 'Glute bridges', 'legs', 1, [10, 15, 20], 40),
  e('calf_raise', 'Calf raises', 'legs', 1, [12, 20, 25], 40),
  e('squat', 'Bodyweight squats', 'legs', 1, [10, 15, 25], 50, { stress: ['knees'] }),
  e('reverse_lunge', 'Reverse lunges', 'legs', 2, [8, 12, 16], 30, { stress: ['knees'] }),
  e('wall_sit', 'Wall sit', 'legs', 1, [20, 30, 45], 90, { unit: 'seconds', stress: ['knees'] }),
  e('jump_squat', 'Jump squats', 'legs', 3, [8, 12, 15], 25, { stress: ['knees'] }),
  e('goblet_squat', 'Goblet squats', 'legs', 2, [8, 12, 15], 25, { equipment: ['dumbbells'], stress: ['knees'] }),
  // Pull
  e('negative_pullup', 'Negative pullups', 'pull', 1, [3, 4, 6], 10, { equipment: ['pullup_bar'], stress: ['shoulders'], secPerRep: 6, tip: 'Jump up, lower yourself slowly.' }),
  e('dead_hang', 'Dead hang', 'pull', 1, [10, 20, 30], 60, { equipment: ['pullup_bar'], unit: 'seconds', stress: ['shoulders'] }),
  e('band_pullup', 'Band-assisted pullups', 'pull', 2, [4, 6, 8], 15, { equipment: ['pullup_bar', 'bands'], stress: ['shoulders'], secPerRep: 4 }),
  e('chinup', 'Chin-ups', 'pull', 2, [2, 5, 8], 15, { equipment: ['pullup_bar'], stress: ['shoulders'], secPerRep: 4 }),
  e('pullup', 'Pullups', 'pull', 3, [3, 6, 10], 20, { equipment: ['pullup_bar'], stress: ['shoulders'], secPerRep: 4 }),
  e('inverted_row', 'Table rows', 'pull', 2, [6, 10, 15], 25, { stress: ['shoulders'], tip: 'Lie under a sturdy table and pull your chest up to it.' }),
  e('superman', 'Supermans', 'pull', 1, [10, 12, 15], 25, { stress: ['back'] }),
  e('reverse_snow_angel', 'Reverse snow angels', 'pull', 1, [8, 12, 15], 25, { stress: ['back'], tip: 'Lie face down, lift your chest and sweep your arms from your sides to overhead.' }),
  e('towel_row', 'Towel rows', 'pull', 2, [6, 10, 12], 20, { stress: ['shoulders'], tip: 'Loop a towel around a sturdy door handle (door closed), lean back and row yourself up.' }),
  e('band_row', 'Band rows', 'pull', 1, [10, 12, 15], 25, { equipment: ['bands'] }),
  e('db_row', 'Dumbbell rows', 'pull', 2, [8, 10, 12], 20, { equipment: ['dumbbells'], stress: ['back'] }),
  // Core
  e('dead_bug', 'Dead bugs', 'core', 1, [8, 12, 16], 30),
  e('crunch', 'Crunches', 'core', 1, [12, 20, 30], 50, { secPerRep: 2 }),
  e('situp', 'Situps', 'core', 1, [10, 15, 25], 50, { stress: ['back'] }),
  e('plank', 'Plank', 'core', 1, [20, 30, 45], 120, { unit: 'seconds', stress: ['wrists', 'shoulders'] }),
  e('bicycle_crunch', 'Bicycle crunches', 'core', 2, [12, 20, 30], 50, { secPerRep: 2 }),
  e('leg_raise', 'Leg raises', 'core', 2, [8, 12, 15], 25, { stress: ['back'] }),
  e('mountain_climber', 'Mountain climbers', 'core', 2, [20, 30, 40], 60, { stress: ['wrists'], secPerRep: 1.5 }),
  e('russian_twist', 'Russian twists', 'core', 2, [12, 20, 30], 50, { stress: ['back'], secPerRep: 2 }),
  e('hollow_hold', 'Hollow hold', 'core', 3, [15, 20, 30], 60, { unit: 'seconds', stress: ['back'] }),
]

const BY_ID = new Map(LIBRARY.map((x) => [x.id, x]))
/** Exercises where a weight can be logged. */
export const isWeighted = (ex: Pick<Exercise, 'equipment'> | undefined): boolean => !!ex && ex.equipment.includes('dumbbells')

export const exerciseById = (id: string): Exercise | undefined => BY_ID.get(id)

export const FOCUS_ORDER: readonly Focus[] = ['push', 'legs', 'pull', 'core']
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  pullup_bar: 'Pullup bar',
  dumbbells: 'Dumbbells',
  bands: 'Resistance bands',
}
export const LIMITATION_LABEL: Record<Limitation, string> = {
  knees: 'Knees', wrists: 'Wrists', shoulders: 'Shoulders', back: 'Lower back',
}
export const FOCUS_LABEL = { push: 'Push', legs: 'Legs', pull: 'Pull', core: 'Core', mixed: 'Mixed', full: 'Full body', upper: 'Upper body', lower: 'Lower body' } as const
