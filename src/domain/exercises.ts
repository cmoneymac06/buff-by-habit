import type { CustomExercise, Equipment, Focus, Limitation, Muscle } from './types'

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
  /** Body parts it works. */
  muscles: Muscle[]
  unit: 'reps' | 'seconds'
  /** Starting target per set for [beginner, intermediate, advanced]. */
  baseReps: [number, number, number]
  /** Progression cap before another set is added. */
  maxReps: number
  secPerRep: number
  /** A weight can be logged for it. */
  weighted: boolean
  /** Made by the user. */
  custom?: boolean
  tip?: string
}

/** Equipment where a weight is normally logged. */
const WEIGHT_EQUIPMENT: readonly Equipment[] = ['dumbbells', 'barbell', 'smith_machine', 'kettlebell', 'cables']

/** Muscles usually worked by a day type, for exercises that don't list their own. */
export const DEFAULT_MUSCLES: Record<Focus, Muscle[]> = {
  push: ['chest', 'triceps'], pull: ['back', 'biceps'], legs: ['quads', 'glutes'], core: ['abs'], cardio: ['full_body'],
}
export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', back: 'Back', biceps: 'Biceps', lower_back: 'Lower back',
  quads: 'Quads', glutes: 'Glutes', hamstrings: 'Hamstrings', calves: 'Calves', abs: 'Abs', full_body: 'Whole body',
}
/** Muscles to offer for each day type when making an exercise. */
export const MUSCLES_BY_FOCUS: Record<Focus, Muscle[]> = {
  push: ['chest', 'shoulders', 'triceps'], pull: ['back', 'biceps', 'lower_back'], legs: ['quads', 'glutes', 'hamstrings', 'calves'],
  core: ['abs', 'lower_back'], cardio: ['full_body', 'abs', 'quads'],
}

const e = (
  id: string, name: string, focus: Focus, difficulty: 1 | 2 | 3, baseReps: [number, number, number], maxReps: number,
  opts: { equipment?: Equipment[]; stress?: Limitation[]; muscles?: Muscle[]; unit?: 'reps' | 'seconds'; secPerRep?: number; weighted?: boolean; tip?: string } = {},
): Exercise => ({
  id, name, focus, difficulty, baseReps, maxReps,
  equipment: opts.equipment ?? [], stress: opts.stress ?? [], muscles: opts.muscles ?? DEFAULT_MUSCLES[focus], unit: opts.unit ?? 'reps',
  secPerRep: opts.secPerRep ?? 3, tip: opts.tip,
  weighted: opts.weighted ?? (opts.equipment ?? []).some((q) => WEIGHT_EQUIPMENT.includes(q)),
})

/**
 * Every focus keeps at least one bodyweight, no-stress option so a plan can
 * always be generated, whatever the user's equipment or limitations.
 */
const OLD_LIBRARY: readonly Exercise[] = [
  // Push
  e('wall_pushup', 'Wall pushups', 'push', 1, [12, 18, 25], 40, { tip: 'Hands on a wall, body in a straight line.' }),
  e('incline_pushup', 'Incline pushups', 'push', 1, [8, 12, 18], 30, { stress: ['wrists'], tip: 'Hands on a sturdy table or counter.' }),
  e('knee_pushup', 'Knee pushups', 'push', 1, [6, 10, 15], 25, { stress: ['wrists'] }),
  e('pushup', 'Pushups', 'push', 2, [8, 12, 20], 40, { stress: ['wrists', 'shoulders'] }),
  e('bench_dip', 'Chair dips', 'push', 2, [8, 12, 15], 25, { stress: ['wrists', 'shoulders'] }),
  e('diamond_pushup', 'Diamond pushups', 'push', 3, [5, 8, 12], 25, { stress: ['wrists', 'shoulders'] }),
  e('pike_pushup', 'Pike pushups', 'push', 3, [5, 8, 12], 20, { stress: ['neck', 'wrists', 'shoulders'] }),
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
  e('superman', 'Supermans', 'pull', 1, [10, 12, 15], 25, { stress: ['neck', 'back'] }),
  e('reverse_snow_angel', 'Reverse snow angels', 'pull', 1, [8, 12, 15], 25, { stress: ['neck', 'back'], tip: 'Lie face down, lift your chest and sweep your arms from your sides to overhead.' }),
  e('towel_row', 'Towel rows', 'pull', 2, [6, 10, 12], 20, { stress: ['shoulders'], tip: 'Loop a towel around a sturdy door handle (door closed), lean back and row yourself up.' }),
  e('band_row', 'Band rows', 'pull', 1, [10, 12, 15], 25, { equipment: ['bands'] }),
  e('db_row', 'Dumbbell rows', 'pull', 2, [8, 10, 12], 20, { equipment: ['dumbbells'], stress: ['back'] }),
  // Core
  e('dead_bug', 'Dead bugs', 'core', 1, [8, 12, 16], 30),
  e('crunch', 'Crunches', 'core', 1, [12, 20, 30], 50, { stress: ['neck'], secPerRep: 2 }),
  e('situp', 'Situps', 'core', 1, [10, 15, 25], 50, { stress: ['neck', 'back'] }),
  e('plank', 'Plank', 'core', 1, [20, 30, 45], 120, { unit: 'seconds', stress: ['wrists', 'shoulders'] }),
  e('bicycle_crunch', 'Bicycle crunches', 'core', 2, [12, 20, 30], 50, { stress: ['neck'], secPerRep: 2 }),
  e('leg_raise', 'Leg raises', 'core', 2, [8, 12, 15], 25, { stress: ['back'] }),
  e('mountain_climber', 'Mountain climbers', 'core', 2, [20, 30, 40], 60, { stress: ['wrists'], secPerRep: 1.5 }),
  e('russian_twist', 'Russian twists', 'core', 2, [12, 20, 30], 50, { stress: ['back'], secPerRep: 2 }),
  e('hollow_hold', 'Hollow hold', 'core', 3, [15, 20, 30], 60, { unit: 'seconds', stress: ['neck', 'back'] }),
  // Smith machine
  e('smith_squat', 'Smith machine squat', 'legs', 2, [8, 10, 12], 20, { equipment: ['smith_machine'], stress: ['neck', 'knees'], tip: 'Feet slightly forward of the bar, lower until thighs are parallel.' }),
  e('smith_lunge', 'Smith machine lunges', 'legs', 2, [8, 10, 12], 20, { equipment: ['smith_machine'], stress: ['neck', 'knees'] }),
  e('smith_rdl', 'Smith machine Romanian deadlift', 'legs', 2, [8, 10, 12], 20, { equipment: ['smith_machine'], stress: ['back'], tip: 'Push your hips back, keep the bar close to your legs.' }),
  e('smith_calf_raise', 'Smith machine calf raises', 'legs', 1, [12, 15, 20], 30, { equipment: ['smith_machine'] }),
  e('smith_bench_press', 'Smith machine bench press', 'push', 2, [8, 10, 12], 20, { equipment: ['smith_machine', 'bench'], stress: ['shoulders'] }),
  e('smith_shoulder_press', 'Smith machine shoulder press', 'push', 2, [8, 10, 12], 20, { equipment: ['smith_machine', 'bench'], stress: ['neck', 'shoulders'] }),
  e('smith_row', 'Smith machine bent-over row', 'pull', 2, [8, 10, 12], 20, { equipment: ['smith_machine'], stress: ['back'] }),
  e('smith_inverted_row', 'Smith machine inverted row', 'pull', 2, [6, 10, 12], 20, { equipment: ['smith_machine'], stress: ['shoulders'], weighted: false, tip: 'Set the bar at hip height, lie under it and pull your chest to the bar.' }),
  // Barbell
  e('barbell_row', 'Barbell row', 'pull', 2, [8, 10, 12], 20, { equipment: ['barbell'], stress: ['back'] }),
  e('barbell_rdl', 'Barbell Romanian deadlift', 'legs', 2, [8, 10, 12], 20, { equipment: ['barbell'], stress: ['back'] }),
  e('barbell_press', 'Barbell overhead press', 'push', 2, [6, 8, 10], 15, { equipment: ['barbell'], stress: ['neck', 'shoulders'] }),
  e('barbell_bench', 'Barbell bench press', 'push', 2, [6, 8, 10], 15, { equipment: ['barbell', 'bench'], stress: ['shoulders'] }),
  // Bench
  e('db_bench_press', 'Dumbbell bench press', 'push', 2, [8, 10, 12], 20, { equipment: ['dumbbells', 'bench'], stress: ['shoulders'] }),
  e('step_up', 'Step-ups', 'legs', 1, [8, 10, 12], 20, { equipment: ['bench'], stress: ['knees'], weighted: true }),
  // Kettlebell
  e('kb_swing', 'Kettlebell swings', 'legs', 2, [10, 15, 20], 30, { equipment: ['kettlebell'], stress: ['back'], secPerRep: 2, tip: 'Snap your hips forward. Your arms just guide the bell.' }),
  e('kb_goblet_squat', 'Kettlebell goblet squats', 'legs', 2, [8, 12, 15], 25, { equipment: ['kettlebell'], stress: ['knees'] }),
  e('kb_row', 'Kettlebell rows', 'pull', 2, [8, 10, 12], 20, { equipment: ['kettlebell'], stress: ['back'] }),
  e('kb_press', 'Kettlebell press', 'push', 2, [6, 8, 10], 15, { equipment: ['kettlebell'], stress: ['neck', 'shoulders'] }),
  // Cable machine
  e('cable_row', 'Seated cable row', 'pull', 2, [8, 10, 12], 20, { equipment: ['cables'] }),
  e('cable_pulldown', 'Lat pulldown', 'pull', 2, [8, 10, 12], 20, { equipment: ['cables'], stress: ['shoulders'] }),
  e('cable_pushdown', 'Triceps pushdown', 'push', 2, [10, 12, 15], 25, { equipment: ['cables'] }),
  e('cable_crunch', 'Cable crunch', 'core', 2, [10, 12, 15], 25, { stress: ['neck'], equipment: ['cables'] }),
]

/**
 * The exercises the app offers: bodyweight options for every day type, and at
 * least two for each piece of equipment. Every one has a day type, the muscles it
 * works, the joints it is tough on, and whether it uses weights.
 */
export const LIBRARY: readonly Exercise[] = [
  // Push
  e('wall_pushup', 'Wall pushups', 'push', 1, [12, 18, 25], 40, { muscles: ['chest', 'shoulders'], tip: 'Hands on a wall, body in a straight line.' }),
  e('incline_pushup', 'Incline pushups', 'push', 1, [8, 12, 18], 30, { muscles: ['chest', 'triceps'], stress: ['wrists'], tip: 'Hands on a sturdy table or counter.' }),
  e('pushup', 'Pushups', 'push', 2, [8, 12, 20], 40, { muscles: ['chest', 'triceps'], stress: ['wrists', 'shoulders'] }),
  e('diamond_pushup', 'Diamond pushups', 'push', 3, [5, 8, 12], 25, { muscles: ['triceps', 'chest'], stress: ['wrists', 'shoulders'] }),
  e('bench_dip', 'Chair dips', 'push', 2, [8, 12, 15], 25, { muscles: ['triceps'], stress: ['wrists', 'shoulders'] }),
  e('db_floor_press', 'Dumbbell floor press', 'push', 2, [8, 10, 12], 20, { muscles: ['chest', 'triceps'], equipment: ['dumbbells'], stress: ['shoulders'] }),
  e('smith_bench_press', 'Smith machine bench press', 'push', 2, [8, 10, 12], 20, { muscles: ['chest', 'triceps'], equipment: ['smith_machine', 'bench'], stress: ['shoulders'] }),
  e('kb_press', 'Kettlebell press', 'push', 2, [6, 8, 10], 15, { muscles: ['shoulders', 'triceps'], equipment: ['kettlebell'], stress: ['neck', 'shoulders'] }),
  // Pull
  e('inverted_row', 'Table rows', 'pull', 2, [6, 10, 15], 25, { muscles: ['back', 'biceps'], stress: ['shoulders'], tip: 'Lie under a sturdy table and pull your chest up to it.' }),
  e('superman', 'Supermans', 'pull', 1, [10, 12, 15], 25, { muscles: ['lower_back'], stress: ['neck', 'back'] }),
  e('negative_pullup', 'Negative pullups', 'pull', 1, [3, 4, 6], 10, { muscles: ['back', 'biceps'], equipment: ['pullup_bar'], stress: ['shoulders'], secPerRep: 6, tip: 'Jump up, lower yourself slowly.' }),
  e('pullup', 'Pullups', 'pull', 3, [3, 6, 10], 20, { muscles: ['back', 'biceps'], equipment: ['pullup_bar'], stress: ['shoulders'], secPerRep: 4 }),
  e('band_row', 'Band rows', 'pull', 1, [10, 12, 15], 25, { muscles: ['back'], equipment: ['bands'] }),
  e('db_row', 'Dumbbell rows', 'pull', 2, [8, 10, 12], 20, { muscles: ['back', 'biceps'], equipment: ['dumbbells'], stress: ['back'] }),
  e('smith_row', 'Smith machine bent-over row', 'pull', 2, [8, 10, 12], 20, { muscles: ['back'], equipment: ['smith_machine'], stress: ['back'] }),
  e('barbell_row', 'Barbell row', 'pull', 2, [8, 10, 12], 20, { muscles: ['back', 'biceps'], equipment: ['barbell'], stress: ['back'] }),
  e('cable_pulldown', 'Lat pulldown', 'pull', 2, [8, 10, 12], 20, { muscles: ['back', 'biceps'], equipment: ['cables'], stress: ['shoulders'] }),
  // Legs
  e('squat', 'Bodyweight squats', 'legs', 1, [10, 15, 25], 50, { muscles: ['quads', 'glutes'], stress: ['knees'] }),
  e('reverse_lunge', 'Reverse lunges', 'legs', 2, [8, 12, 16], 30, { muscles: ['quads', 'glutes'], stress: ['knees'] }),
  e('glute_bridge', 'Glute bridges', 'legs', 1, [10, 15, 20], 40, { muscles: ['glutes', 'hamstrings'] }),
  e('calf_raise', 'Calf raises', 'legs', 1, [12, 20, 25], 40, { muscles: ['calves'] }),
  e('wall_sit', 'Wall sit', 'legs', 1, [20, 30, 45], 90, { muscles: ['quads'], unit: 'seconds', stress: ['knees'] }),
  e('goblet_squat', 'Goblet squats', 'legs', 2, [8, 12, 15], 25, { muscles: ['quads', 'glutes'], equipment: ['dumbbells'], stress: ['knees'] }),
  e('smith_squat', 'Smith machine squat', 'legs', 2, [8, 10, 12], 20, { muscles: ['quads', 'glutes'], equipment: ['smith_machine'], stress: ['knees', 'neck'], tip: 'Feet slightly forward of the bar, lower until thighs are parallel.' }),
  e('barbell_rdl', 'Barbell Romanian deadlift', 'legs', 2, [8, 10, 12], 20, { muscles: ['hamstrings', 'glutes'], equipment: ['barbell'], stress: ['back'] }),
  e('kb_swing', 'Kettlebell swings', 'legs', 2, [10, 15, 20], 30, { muscles: ['glutes', 'hamstrings'], equipment: ['kettlebell'], stress: ['back'], secPerRep: 2, tip: 'Snap your hips forward. Your arms just guide the bell.' }),
  // Core
  e('dead_bug', 'Dead bugs', 'core', 1, [8, 12, 16], 30),
  e('leg_raise', 'Leg raises', 'core', 2, [8, 12, 15], 25, { stress: ['back'] }),
  e('plank', 'Plank', 'core', 1, [20, 30, 45], 120, { muscles: ['abs', 'shoulders'], unit: 'seconds', stress: ['wrists', 'shoulders'] }),
  e('crunch', 'Crunches', 'core', 1, [12, 20, 30], 50, { stress: ['neck'], secPerRep: 2 }),
  // Cardio
  e('jumping_jack', 'Jumping jacks', 'cardio', 1, [30, 45, 60], 120, { unit: 'seconds', stress: ['knees'] }),
  e('high_knees', 'High knees', 'cardio', 1, [20, 30, 40], 90, { unit: 'seconds', stress: ['knees'] }),
  e('mountain_climber', 'Mountain climbers', 'cardio', 2, [20, 30, 40], 60, { muscles: ['abs', 'full_body'], stress: ['wrists'], secPerRep: 1.5 }),
  e('burpee', 'Burpees', 'cardio', 3, [6, 10, 14], 25, { stress: ['wrists', 'knees'], secPerRep: 4 }),
]

const NEW_IDS = new Set(LIBRARY.map((x) => x.id))
/** Exercises no longer offered. They still resolve by id, so old plans and history keep their names. */
const LEGACY: readonly Exercise[] = OLD_LIBRARY.filter((x) => !NEW_IDS.has(x.id))

const BUILT_IN_BY_ID = new Map([...LEGACY, ...LIBRARY].map((x) => [x.id, x]))

/**
 * Exercises the user created. The app sets these whenever its records change
 * (see useApp). Deleted ones still resolve by id, so old plans and history keep
 * their names, but they are left out of `allExercises`.
 */
let customActive: Exercise[] = []
let customById = new Map<string, Exercise>()
let customEquipment: Record<string, string> = {}

/** Turns the user's current custom exercise records into library entries. */
export function customToExercise(c: CustomExercise): Exercise {
  return {
    id: c.exerciseId, name: c.name, focus: c.focus, equipment: c.equipment, difficulty: 1, stress: c.stress ?? [], muscles: c.muscles ?? DEFAULT_MUSCLES[c.focus],
    unit: c.unit,
    baseReps: c.unit === 'seconds' ? [20, 30, 45] : [8, 10, 12],
    maxReps: c.unit === 'seconds' ? 90 : 30,
    secPerRep: c.unit === 'seconds' ? 1 : 3,
    weighted: c.weighted, custom: true,
  }
}

/** `all` includes deleted ones (to resolve ids); `labels` names equipment the user added. */
export function setCustomExercises(current: readonly CustomExercise[], all: readonly CustomExercise[] = current): void {
  customActive = current.map(customToExercise)
  customById = new Map(all.map((c) => [c.exerciseId, customToExercise(c)]))
  customEquipment = Object.assign({}, ...all.map((c) => c.equipmentLabels ?? {}))
}

/** Built-in plus the user's own exercises. */
export const allExercises = (): readonly Exercise[] => (customActive.length ? [...LIBRARY, ...customActive] : LIBRARY)

/** Exercises where a weight can be logged. */
export const isWeighted = (ex: Pick<Exercise, 'weighted'> | undefined): boolean => !!ex?.weighted

/**
 * The next step up for an exercise, tried when the user can do what an advanced
 * trainee starts at (baseReps[2]) and is ready to progress.
 */
export const LADDERS: readonly (readonly string[])[] = [
  ['wall_pushup', 'incline_pushup', 'pushup', 'diamond_pushup'],
  ['negative_pullup', 'pullup'],
  ['squat', 'reverse_lunge'],
  ['dead_bug', 'leg_raise'],
]
/** Exercises removed from the library, and where they used to lead. */
const LEGACY_HARDER: Record<string, string> = { knee_pushup: 'pushup', band_pullup: 'pullup', chinup: 'pullup', towel_row: 'inverted_row', crunch: 'bicycle_crunch', plank: 'hollow_hold', leg_raise: 'hollow_hold' }
export const HARDER_VERSION: Readonly<Record<string, string>> = {
  ...LEGACY_HARDER,
  ...Object.fromEntries(LADDERS.flatMap((l) => l.slice(0, -1).map((id, i) => [id, l[i + 1]]))),
}

/** The progression an exercise sits on: every step in order and which one this is. Null when it stands alone. */
export function ladderOf(id: string): { steps: string[]; index: number } | null {
  const l = LADDERS.find((x) => x.includes(id))
  return l ? { steps: [...l], index: l.indexOf(id) } : null
}

/** True once the user is doing reps (or seconds) that an advanced trainee would start at. */
export const readyForHarder = (ex: Pick<Exercise, 'baseReps'>, reps: number): boolean => reps >= ex.baseReps[2]

export const exerciseById = (id: string): Exercise | undefined => BUILT_IN_BY_ID.get(id) ?? customById.get(id)

/** The four muscle-based day types, used when a day mixes everything. Cardio is chosen on purpose, never mixed in. */
export const FOCUS_ORDER: readonly Focus[] = ['push', 'legs', 'pull', 'core']
export const ALL_FOCUS: readonly Focus[] = ['push', 'pull', 'legs', 'core', 'cardio']
export const BUILT_IN_EQUIPMENT_LABEL: Record<string, string> = {
  pullup_bar: 'Pullup bar',
  dumbbells: 'Dumbbells',
  bands: 'Resistance bands',
  bench: 'Bench',
  barbell: 'Barbell',
  smith_machine: 'Smith machine',
  kettlebell: 'Kettlebell',
  cables: 'Cable machine',
}
/** Every piece of equipment the user can pick: built-in first, then ones they added. */
export const allEquipment = (): Equipment[] => [...Object.keys(BUILT_IN_EQUIPMENT_LABEL), ...Object.keys(customEquipment).filter((q) => !(q in BUILT_IN_EQUIPMENT_LABEL))]
export const equipmentLabel = (id: Equipment): string => BUILT_IN_EQUIPMENT_LABEL[id] ?? customEquipment[id] ?? id

/** Id for a piece of equipment the user typed in. */
export const customEquipmentId = (label: string): string => 'custom_' + (label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'item')
export const LIMITATION_LABEL: Record<Limitation, string> = {
  knees: 'Knees', wrists: 'Wrists', shoulders: 'Shoulders', back: 'Lower back', neck: 'Neck',
}
export const FOCUS_LABEL = { push: 'Push', legs: 'Legs', pull: 'Pull', core: 'Core', cardio: 'Cardio', mixed: 'All-round', full: 'Full body', upper: 'Upper body', lower: 'Lower body' } as const
