import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dateKeyFromInstant, nextWeekStart, weekStartOf } from '../domain/dates'
import { buildBackup, type BackupFile } from '../domain/backup'
import { generateDay, type PrefsInput } from '../domain/generator'
import { buildRun, completeCurrent, resultsOf, setWeight as setRunWeight, skipCurrent, wasTooLight } from '../domain/guided'
import { applySwaps, easyWeekOffer, isEasyWeek, proposeSwaps, swapDue, type SwapOffer } from '../domain/variety'
import { customEquipmentId, exerciseById, isWeighted, setCustomExercises } from '../domain/exercises'
import { easyWeight } from '../domain/weights'
import { latestPlan, nextPlanDay } from '../domain/plan'
import { applySuggestion, suggestProgression, type Suggestion } from '../domain/progression'
import { BUILT_IN_SPLITS, builtInById, currentSavedSplits, daysFromBuiltIn, latestCustomExercises, daysFromSaved, recommendedSplit, savedSplitFromPlan } from '../domain/splits'
import { evaluate, type Evaluation } from '../domain/streak'
import { completionInstantMs, elapsedSeconds, isComplete, pause, resume, startTimer } from '../domain/timer'
import * as chk from '../domain/check'
import { adjustOne, applyChoices, currentWeight, setPlannedWeight, type AdjustContext, type Choice } from '../domain/adjust'
import type { ActiveTimer, CheckResult, CheckSetup, CustomExercise, VarietyEvent, Focus, GoalVersion, PlanDay, DayFocus, PlanPreferences, PlanVersion, Profile, SavedSplit, Session, SessionDetail, Weekday } from '../domain/types'
import { IdbRepository } from '../storage/idbRepository'
import type { Repository } from '../storage/repository'

const MIN_SAVED_PARTIAL_SECONDS = 60

const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const uuid = () => crypto.randomUUID()

export interface NewExercise {
  name: string
  focus: Focus
  /** Ids of equipment it needs. */
  equipment: string[]
  /** Names of new equipment the user typed, which become equipment of their own. */
  newEquipment: string[]
  unit: 'reps' | 'seconds'
  weighted: boolean
}

export interface AppState {
  loading: boolean
  /** Set when local storage could not be opened. */
  loadError: string | null
  profile: Profile | null
  goals: GoalVersion[]
  sessions: Session[]
  timer: ActiveTimer | null
  today: string
  evaluation: Evaluation
  /** The goal that will apply from next Monday, if one is pending. */
  pendingGoal: GoalVersion | null
  preferences: PlanPreferences | null
  plan: PlanVersion | null
  details: SessionDetail[]
  /** The plan day that comes next in the rotation. */
  nextDay: PlanDay | null
  /** Progression suggestions keyed by plan day id. */
  suggestions: Record<string, Suggestion>
  /** Keeping workouts fresh: what is on offer now, and whether this is an easy week. */
  variety: { easyWeek: boolean; easyOffer: boolean; swapOffer: SwapOffer | null }
  /** Accept (`yes`) or decline an offered easy week or set of swaps. */
  answerEasyWeek(yes: boolean): Promise<void>
  answerSwaps(yes: boolean): Promise<void>
  /** The goal's minutes/days no longer match the plan it was built for. */
  planStale: boolean
  /** The workout that just finished, for the completion screen. */
  lastResult: { session: Session; detail: SessionDetail | null } | null
  clearLastResult(): void
  /** Everything on this device, ready to save to a file. */
  exportBackup(): BackupFile | null
  /** Replaces this device's data with a backup. */
  importBackup(b: BackupFile): Promise<void>
  /** Splits the user saved, newest version of each. */
  savedSplits: SavedSplit[]
  /** Replace the plan with a built-in split (`builtin`) or one of the user's saved splits. */
  switchSplit(ref: { kind: 'builtin'; id: string } | { kind: 'saved'; splitId: string } | { kind: 'custom' }): Promise<void>
  /** Save the current plan as a named split the user can pick later. */
  saveCurrentAsSplit(name: string): Promise<void>
  renameSavedSplit(splitId: string, name: string): Promise<void>
  deleteSavedSplit(splitId: string): Promise<void>
  /** Exercises the user made, newest version of each, without deleted ones. */
  customExercises: CustomExercise[]
  /** Adds an exercise (and any new equipment, which the user then owns). Returns its id. */
  addCustomExercise(input: NewExercise): Promise<string | null>
  deleteCustomExercise(exerciseId: string): Promise<void>
  /** A fresh day for a focus, from the user's preferences and goal. */
  buildDay(focus: DayFocus): PlanDay | null
  savePreferences(input: PrefsInput): Promise<void>
  regeneratePlan(): Promise<void>
  savePlanDays(days: PlanDay[]): Promise<void>
  acceptSuggestion(s: Suggestion): Promise<void>
  /** Applies one choice per exercise (by exercise id) to a plan day. */
  adjustDay(dayId: string, choices: Record<string, Choice>): Promise<void>
  /** Nudges a single exercise: fewer or more reps, or more weight. */
  adjustExercise(dayId: string, exerciseId: string, action: 'lessReps' | 'reps' | 'weight'): Promise<void>
  /** Sets the weight an exercise starts at, any time (first time included). */
  setExerciseWeight(dayId: string, exerciseId: string, weight: number): Promise<void>
  /** What the adjust controls need to work out each choice. */
  adjustContext: AdjustContext
  completeExercise(): Promise<void>
  skipExercise(): Promise<void>
  /** Sets the weight for the current exercise and its remaining rounds. */
  setWeight(weight: number | undefined): Promise<void>
  setupGoal(weekdays: Weekday[], minutes: number): Promise<void>
  changeGoal(weekdays: Weekday[], minutes: number): Promise<void>
  startWorkout(opts?: { timerOnly?: boolean; dayId?: string }): Promise<void>
  pauseTimer(): Promise<void>
  resumeTimer(): Promise<void>
  /** Ends the timer. `complete` saves a counted session; otherwise a partial. */
  finishTimer(complete: boolean): Promise<Session | null>
  discardTimer(): Promise<void>
  /** Fitness check: past results, the moves to test, and whether one can start (first, ready, or locked). */
  checkResults: CheckResult[]
  checkMoves: string[]
  checkStatus: chk.CheckStatus
  /** Home should nudge the user to take a check now. */
  checkPrompt: boolean
  /** Starts a check with these moves. Does nothing while locked or while a timer runs. */
  startCheck(exerciseIds: string[]): Promise<void>
  checkBeginTests(): Promise<void>
  /** Records the count for the current move. */
  checkLog(value: number): Promise<void>
  checkNextTest(): Promise<void>
}

export function useApp(repoOverride?: Repository): AppState {
  const repo = useMemo<Repository>(() => repoOverride ?? new IdbRepository(), [repoOverride])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [goals, setGoals] = useState<GoalVersion[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [timer, setTimer] = useState<ActiveTimer | null>(null)
  const [prefsList, setPrefsList] = useState<PlanPreferences[]>([])
  const [plans, setPlans] = useState<PlanVersion[]>([])
  const [splitRecords, setSplitRecords] = useState<SavedSplit[]>([])
  const [customRecords, setCustomRecords] = useState<CustomExercise[]>([])
  const [details, setDetails] = useState<SessionDetail[]>([])
  const [checkSetups, setCheckSetups] = useState<CheckSetup[]>([])
  const [checkResults, setCheckResults] = useState<CheckResult[]>([])
  const [lastResult, setLastResult] = useState<AppState['lastResult']>(null)
  const [now, setNow] = useState(() => Date.now())
  const finishing = useRef(false)

  const load = useCallback(async () => {
   try {
    const p = await repo.getProfile()
    setProfile(p)
    if (p) {
      setGoals(await repo.listGoals(p.userId))
      setSessions(await repo.listSessions(p.userId))
      setPrefsList(await repo.listPreferences(p.userId))
      setPlans(await repo.listPlans(p.userId))
      setSplitRecords(await repo.listSavedSplits(p.userId))
      setCustomRecords(await repo.listCustomExercises(p.userId))
      setDetails(await repo.listSessionDetails(p.userId))
      setCheckSetups(await repo.listCheckSetups(p.userId))
      setCheckResults(await repo.listCheckResults(p.userId))
    }
    setTimer(await repo.getActiveTimer())
   } catch (e) {
    setLoadError(e instanceof Error ? e.message : 'Storage is unavailable')
   }
   setLoading(false)
  }, [repo])

  useEffect(() => {
    void load()
  }, [load])

  // Keep "today" fresh when the app returns to the foreground or at midnight.
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    const id = setInterval(refresh, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      clearInterval(id)
    }
  }, [])

  const tz = deviceTimezone()
  const today = dateKeyFromInstant(now, tz)

  const evaluation = useMemo(() => evaluate({ goals, sessions, today }), [goals, sessions, today])

  const pendingGoal = useMemo(
    () => [...goals].filter((g) => g.effectiveFrom > today).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1) ?? null,
    [goals, today],
  )

  const preferences = useMemo(() => [...prefsList].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1) ?? null, [prefsList])
  const plan = useMemo(() => latestPlan(plans), [plans])
  const nextDay = useMemo(() => nextPlanDay(plan, sessions, details), [plan, sessions, details])
  const latestGoal = useMemo(
    () => [...goals].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.createdAt.localeCompare(b.createdAt)).at(-1) ?? null,
    [goals],
  )
  const planStale =
    !!plan && !!latestGoal &&
    (plan.basis.minutes !== latestGoal.minutesPerWorkout || plan.basis.daysPerWeek !== latestGoal.plannedWeekdays.length)
  const easyWeek = useMemo(() => isEasyWeek(plans, today), [plans, today])
  const suggestions = useMemo(() => {
    const out: Record<string, Suggestion> = {}
    if (!plan || easyWeek) return out // no level-ups in an easy week
    for (const d of plan.days) {
      const sg = suggestProgression(d, preferences?.level ?? 'intermediate', sessions, details, preferences ?? undefined)
      if (sg) out[d.id] = sg
    }
    return out
  }, [plan, preferences, sessions, details, easyWeek])
  const variety = useMemo(() => {
    const easyOffer = !easyWeek && !!plan && easyWeekOffer(plans, sessions, today)
    const swapOffer =
      !easyWeek && !easyOffer && plan && preferences && swapDue(plans, sessions, now) ? proposeSwaps(plan, preferences, sessions, details, now) : null
    return { easyWeek, easyOffer, swapOffer }
  }, [easyWeek, plan, plans, sessions, details, preferences, today, now])

  const meta = useCallback(
    (p: Profile) => ({ id: uuid(), userId: p.userId, deviceId: p.deviceId, createdAt: new Date().toISOString() }),
    [],
  )

  const addPlan = useCallback(
    async (days: PlanDay[], source: PlanVersion['source'], basis: PlanVersion['basis'], from?: Pick<PlanVersion, 'splitId' | 'splitName'>, event?: VarietyEvent) => {
      if (!profile) return
      const v: PlanVersion = { ...meta(profile), days, basis, source, ...(from?.splitId ? { splitId: from.splitId, splitName: from.splitName } : {}), ...(event ? { variety: event } : {}) }
      await repo.addPlan(v)
      setPlans((prev) => [...prev, v])
    },
    [profile, repo, meta],
  )

  const savedSplits = useMemo(() => currentSavedSplits(splitRecords), [splitRecords])

  // Registered while rendering so everything below sees the user's exercises on first paint.
  const customExercises = useMemo(() => {
    const all = latestCustomExercises(customRecords)
    const active = all.filter((x) => !x.deleted)
    setCustomExercises(active, all)
    return active
  }, [customRecords])

  /** Days and labels for the split a rebuild should use: the plan's own split, else the recommended one. */
  const rebuild = useCallback(
    (prefs: PrefsInput, basis: PlanVersion['basis']) => {
      const saved = savedSplits.find((s) => s.splitId === plan?.splitId)
      if (saved) return { days: daysFromSaved(saved, prefs, basis.minutes), from: { splitId: saved.splitId, splitName: saved.name } }
      const split = builtInById(plan?.splitId) ?? recommendedSplit(basis.daysPerWeek)
      return { days: daysFromBuiltIn(split, prefs, basis.minutes, basis.daysPerWeek), from: { splitId: split.id, splitName: split.name } }
    },
    [plan, savedSplits],
  )

  const savePreferences = useCallback(
    async (input: PrefsInput) => {
      if (!profile || !latestGoal) return
      const prefs: PlanPreferences = { ...meta(profile), ...input }
      await repo.addPreferences(prefs)
      setPrefsList((prev) => [...prev, prefs])
      const basis = { minutes: latestGoal.minutesPerWorkout, daysPerWeek: latestGoal.plannedWeekdays.length }
      const r = rebuild(input, basis)
      await addPlan(r.days, 'generated', basis, r.from)
    },
    [profile, latestGoal, repo, meta, addPlan, rebuild],
  )

  const regeneratePlan = useCallback(async () => {
    if (!preferences || !latestGoal) return
    const basis = { minutes: latestGoal.minutesPerWorkout, daysPerWeek: latestGoal.plannedWeekdays.length }
    const r = rebuild(preferences, basis)
    await addPlan(r.days, 'generated', basis, r.from)
  }, [preferences, latestGoal, addPlan, rebuild])

  const switchSplit = useCallback(
    async (ref: { kind: 'builtin'; id: string } | { kind: 'saved'; splitId: string } | { kind: 'custom' }) => {
      if (ref.kind === 'custom') {
        // Keep the days as they are; just label the plan Custom so it's clear you're building your own.
        if (plan) await addPlan(plan.days, 'edited', plan.basis, { splitId: 'custom', splitName: 'Custom' })
        return
      }
      if (!preferences || !latestGoal) return
      const basis = { minutes: latestGoal.minutesPerWorkout, daysPerWeek: latestGoal.plannedWeekdays.length }
      if (ref.kind === 'builtin') {
        const split = BUILT_IN_SPLITS.find((x) => x.id === ref.id)
        if (!split) return
        await addPlan(daysFromBuiltIn(split, preferences, basis.minutes, basis.daysPerWeek), 'generated', basis, { splitId: split.id, splitName: split.name })
      } else {
        const saved = savedSplits.find((x) => x.splitId === ref.splitId)
        if (!saved) return
        await addPlan(daysFromSaved(saved, preferences, basis.minutes), 'generated', basis, { splitId: saved.splitId, splitName: saved.name })
      }
    },
    [preferences, latestGoal, savedSplits, plan, addPlan],
  )

  const addSplitRecord = useCallback(
    async (rec: SavedSplit) => {
      await repo.addSavedSplit(rec)
      setSplitRecords((prev) => [...prev, rec])
    },
    [repo],
  )

  const saveCurrentAsSplit = useCallback(
    async (name: string) => {
      if (!profile || !plan) return
      await addSplitRecord(savedSplitFromPlan(meta(profile), name, plan))
    },
    [profile, plan, meta, addSplitRecord],
  )

  const renameSavedSplit = useCallback(
    async (splitId: string, name: string) => {
      const cur = savedSplits.find((x) => x.splitId === splitId)
      if (!profile || !cur || !name.trim()) return
      await addSplitRecord({ ...cur, ...meta(profile), name: name.trim() })
    },
    [profile, savedSplits, meta, addSplitRecord],
  )

  const deleteSavedSplit = useCallback(
    async (splitId: string) => {
      const cur = savedSplits.find((x) => x.splitId === splitId)
      if (!profile || !cur) return
      await addSplitRecord({ ...cur, ...meta(profile), deleted: true })
    },
    [profile, savedSplits, meta, addSplitRecord],
  )

  const addCustomExercise = useCallback(
    async (input: NewExercise) => {
      const name = input.name.trim()
      if (!profile || !name) return null
      const labels: Record<string, string> = {}
      const ids = [...input.equipment]
      for (const label of input.newEquipment.map((x) => x.trim()).filter(Boolean)) {
        const id = customEquipmentId(label)
        labels[id] = label
        if (!ids.includes(id)) ids.push(id)
      }
      const rec: CustomExercise = {
        ...meta(profile), exerciseId: uuid(), name, focus: input.focus, equipment: ids,
        ...(Object.keys(labels).length ? { equipmentLabels: labels } : {}), unit: input.unit, weighted: input.weighted,
      }
      await repo.addCustomExercise(rec)
      setCustomRecords((prev) => [...prev, rec])
      // Register now, so callers can look the exercise up before the next render.
      const all = latestCustomExercises([...customRecords, rec])
      setCustomExercises(all.filter((x) => !x.deleted), all)
      // The user has what they just said it needs. Saved without rebuilding the plan, so their edits stay.
      if (preferences && ids.some((q) => !preferences.equipment.includes(q))) {
        const { id: _id, createdAt: _c, deviceId: _d, userId: _u, ...rest } = preferences
        const next: PlanPreferences = { ...meta(profile), ...rest, equipment: [...new Set([...preferences.equipment, ...ids])] }
        await repo.addPreferences(next)
        setPrefsList((prev) => [...prev, next])
      }
      return rec.exerciseId
    },
    [profile, repo, meta, preferences, customRecords],
  )

  const deleteCustomExercise = useCallback(
    async (exerciseId: string) => {
      const cur = customExercises.find((x) => x.exerciseId === exerciseId)
      if (!profile || !cur) return
      const rec: CustomExercise = { ...cur, ...meta(profile), deleted: true }
      await repo.addCustomExercise(rec)
      setCustomRecords((prev) => [...prev, rec])
    },
    [profile, repo, meta, customExercises],
  )

  const buildDay = useCallback(
    (focus: DayFocus) => (preferences && plan ? generateDay(focus, preferences, plan.basis.minutes) : null),
    [preferences, plan],
  )

  const savePlanDays = useCallback(
    async (days: PlanDay[]) => {
      if (!plan) return
      await addPlan(days, 'edited', plan.basis, plan)
    },
    [plan, addPlan],
  )

  const acceptSuggestion = useCallback(
    async (sg: Suggestion) => {
      if (!plan) return
      await addPlan(plan.days.map((d) => (d.id === sg.planDayId ? applySuggestion(d, sg) : d)), 'progressed', plan.basis, plan)
    },
    [plan, addPlan],
  )

  const adjustContext = useMemo<AdjustContext>(
    () => ({ level: preferences?.level ?? 'intermediate', prefs: preferences ?? undefined, weightUnit: preferences?.weightUnit ?? 'lb', sessions, details }),
    [preferences, sessions, details],
  )
  const adjustDay = useCallback(
    async (dayId: string, choices: Record<string, Choice>) => {
      if (!plan) return
      await addPlan(plan.days.map((d) => (d.id === dayId ? applyChoices(d, choices, adjustContext) : d)), 'progressed', plan.basis, plan)
    },
    [plan, addPlan, adjustContext],
  )
  const adjustExercise = useCallback(
    async (dayId: string, exerciseId: string, action: 'lessReps' | 'reps' | 'weight') => {
      if (!plan) return
      const days = plan.days.map((d) => (d.id === dayId ? { ...d, exercises: d.exercises.map((p) => (p.exerciseId === exerciseId ? adjustOne(d, p, action, adjustContext) : p)) } : d))
      await addPlan(days, 'edited', plan.basis, plan)
    },
    [plan, addPlan, adjustContext],
  )

  const setExerciseWeight = useCallback(
    async (dayId: string, exerciseId: string, weight: number) => {
      if (!plan) return
      const unit = adjustContext.weightUnit
      const days = plan.days.map((d) => (d.id === dayId ? { ...d, exercises: d.exercises.map((p) => (p.exerciseId === exerciseId ? setPlannedWeight(p, weight, unit) : p)) } : d))
      await addPlan(days, 'edited', plan.basis, plan)
    },
    [plan, addPlan, adjustContext],
  )

  const answerEasyWeek = useCallback(
    async (yes: boolean) => {
      if (!plan) return
      const weekStart = weekStartOf(today)
      await addPlan(plan.days, 'varied', plan.basis, plan, { kind: yes ? 'easy_week' : 'easy_skipped', weekStart })
    },
    [plan, today, addPlan],
  )

  const answerSwaps = useCallback(
    async (yes: boolean) => {
      if (!plan) return
      const offer = variety.swapOffer
      await addPlan(yes && offer ? applySwaps(plan.days, offer) : plan.days, 'varied', plan.basis, plan, { kind: yes ? 'swap' : 'swap_skipped' })
    },
    [plan, variety.swapOffer, addPlan],
  )

  const addGoal = useCallback(
    async (p: Profile, weekdays: Weekday[], minutes: number, effectiveFrom: string) => {
      const g: GoalVersion = {
        id: uuid(),
        userId: p.userId,
        deviceId: p.deviceId,
        createdAt: new Date().toISOString(),
        effectiveFrom,
        plannedWeekdays: [...weekdays].sort((a, b) => a - b),
        minutesPerWorkout: minutes,
      }
      await repo.addGoal(g)
      setGoals((prev) => [...prev, g])
    },
    [repo],
  )

  const setupGoal = useCallback(
    async (weekdays: Weekday[], minutes: number) => {
      const p: Profile = profile ?? { userId: uuid(), deviceId: uuid(), timezone: tz, createdAt: new Date().toISOString() }
      if (!profile) {
        await repo.saveProfile(p)
        setProfile(p)
      }
      await addGoal(p, weekdays, minutes, dateKeyFromInstant(Date.now(), tz))
    },
    [profile, repo, addGoal, tz],
  )

  const changeGoal = useCallback(
    async (weekdays: Weekday[], minutes: number) => {
      if (!profile) return
      // Takes effect next Monday so past and current weeks are never rewritten.
      await addGoal(profile, weekdays, minutes, nextWeekStart(dateKeyFromInstant(Date.now(), tz)))
    },
    [profile, addGoal, tz],
  )

  const startWorkout = useCallback(
    async (opts?: { timerOnly?: boolean; dayId?: string }) => {
      const g = evaluation.goal
      if (!g || timer) return
      let t = startTimer(uuid(), g.minutesPerWorkout * 60, Date.now())
      const day = (opts?.dayId && plan?.days.find((d) => d.id === opts.dayId)) || nextDay
      if (plan && day && !opts?.timerOnly) {
        // Start each weighted exercise at what the user lifted last time (same unit only).
        const unit = preferences?.weightUnit ?? 'lb'
        const startWeights: Record<string, number> = {}
        for (const p of day.exercises) {
          if (!isWeighted(exerciseById(p.exerciseId))) continue
          // Start at the plan's target weight if the user raised it, otherwise at what they lifted last time.
          const w = currentWeight(p, { level: 'intermediate', prefs: undefined, weightUnit: unit, sessions, details })
          if (w !== null) startWeights[p.exerciseId] = easyWeek ? easyWeight(w, unit) : w
        }
        t = { ...t, guided: buildRun(plan, day, startWeights, easyWeek) }
      }
      await repo.setActiveTimer(t)
      setTimer(t)
    },
    [evaluation.goal, timer, repo, plan, nextDay, preferences, sessions, details, easyWeek],
  )

  const updateRun = useCallback(
    async (step: typeof completeCurrent) => {
      if (!timer?.guided) return
      const fraction = Math.min(1, elapsedSeconds(timer, Date.now()) / timer.plannedSeconds)
      const t = { ...timer, guided: step(timer.guided, fraction) }
      setTimer(t) // update the screen first; saving to storage can lag a moment
      await repo.setActiveTimer(t)
    },
    [timer, repo],
  )
  const completeExercise = useCallback(() => updateRun(completeCurrent), [updateRun])
  const skipExercise = useCallback(() => updateRun(skipCurrent), [updateRun])
  const setWeight = useCallback((w: number | undefined) => updateRun((run) => setRunWeight(run, w)), [updateRun])

  const checkMoves = useMemo(() => chk.currentMoves(checkSetups, preferences?.equipment ?? [], preferences?.level, preferences?.limitations), [checkSetups, preferences])
  const checkStatus = useMemo(() => chk.checkStatus(checkResults, today), [checkResults, today])
  const checkPrompt = chk.shouldPrompt(checkStatus, sessions.filter((x) => x.completed).length, easyWeek)

  const startCheck = useCallback(
    async (ids: string[]) => {
      const g = evaluation.goal
      if (!g || timer || !profile || checkStatus.kind === 'locked' || ids.length === 0) return
      if (ids.join() !== checkMoves.join()) {
        const setup: CheckSetup = { ...meta(profile), exerciseIds: ids }
        await repo.addCheckSetup(setup)
        setCheckSetups((prev) => [...prev, setup])
      }
      const t: ActiveTimer = { ...startTimer(uuid(), g.minutesPerWorkout * 60, Date.now()), check: chk.startRun(ids, Date.now()) }
      await repo.setActiveTimer(t)
      setTimer(t)
    },
    [evaluation.goal, timer, profile, checkStatus, checkMoves, meta, repo],
  )

  const updateCheck = useCallback(
    async (step: (r: NonNullable<ActiveTimer['check']>) => NonNullable<ActiveTimer['check']>) => {
      if (!timer?.check || !profile) return
      const before = timer.check
      const after = step(before)
      if (after === before) return
      const t = { ...timer, check: after }
      setTimer(t)
      await repo.setActiveTimer(t)
      // The last test is logged: keep the results now, even if the cool-down is cut short.
      if (before.phase === 'test' && after.phase === 'cooldown') {
        const rec: CheckResult = { ...meta(profile), sessionId: timer.sessionId, dateKey: dateKeyFromInstant(timer.startedAtMs, tz), results: chk.resultsOf(after) }
        await repo.addCheckResult(rec)
        setCheckResults((prev) => [...prev, rec])
      }
    },
    [timer, profile, repo, meta, tz],
  )
  const checkBeginTests = useCallback(() => updateCheck(chk.beginTests), [updateCheck])
  const checkLog = useCallback((v: number) => updateCheck((r) => chk.logValue(r, v, Date.now())), [updateCheck])
  const checkNextTest = useCallback(() => updateCheck(chk.nextTest), [updateCheck])

  const pauseTimer = useCallback(async () => {
    if (!timer) return
    const t = pause(timer, Date.now())
    setTimer(t)
    await repo.setActiveTimer(t)
  }, [timer, repo])

  const resumeTimer = useCallback(async () => {
    if (!timer) return
    const t = resume(timer, Date.now())
    setTimer(t)
    await repo.setActiveTimer(t)
  }, [timer, repo])

  const finishTimer = useCallback(
    async (complete: boolean) => {
      if (!timer || !profile || finishing.current) return null
      finishing.current = true
      try {
        const nowMs = Date.now()
        const clockDone = complete && isComplete(timer, nowMs)
        // A fitness check whose tests are all logged counts as the day's workout, even if finished before the clock ends.
        const done = clockDone || (complete && timer.check?.phase === 'cooldown')
        const elapsed = clockDone ? timer.plannedSeconds : elapsedSeconds(timer, nowMs)
        let saved: Session | null = null
        if (done || elapsed >= MIN_SAVED_PARTIAL_SECONDS) {
          saved = {
            id: timer.sessionId,
            userId: profile.userId,
            deviceId: profile.deviceId,
            createdAt: new Date().toISOString(),
            startedAt: new Date(timer.startedAtMs).toISOString(),
            endedAt: new Date(clockDone ? completionInstantMs(timer, nowMs) : nowMs).toISOString(),
            timezone: tz,
            dateKey: dateKeyFromInstant(timer.startedAtMs, tz),
            plannedSeconds: timer.plannedSeconds,
            elapsedSeconds: elapsed,
            completed: done,
          }
          await repo.addSession(saved)
          setSessions((prev) => [...prev, saved!])
          let detail: SessionDetail | null = null
          if (timer.guided) {
            const run = timer.guided
            detail = {
              sessionId: saved.id,
              userId: profile.userId,
              planVersionId: run.planVersionId,
              planDayId: run.planDayId,
              focus: run.focus,
              exercises: resultsOf(run, preferences?.weightUnit ?? 'lb'),
              tooLight: done && wasTooLight(run),
              ...(run.easy ? { easy: true } : {}),
            }
            await repo.saveSessionDetail(detail)
            setDetails((prev) => [...prev, detail!])
          }
          if (done) setLastResult({ session: saved, detail })
        }
        await repo.clearActiveTimer()
        setTimer(null)
        return saved
      } finally {
        finishing.current = false
      }
    },
    [timer, profile, repo, tz, preferences],
  )

  const exportBackup = useCallback(
    () =>
      profile
        ? buildBackup({ profile, goals, sessions, sessionDetails: details, preferences: prefsList, plans, savedSplits: splitRecords, customExercises: customRecords, checkSetups, checkResults })
        : null,
    [profile, goals, sessions, details, prefsList, plans, splitRecords, customRecords, checkSetups, checkResults],
  )

  const importBackup = useCallback(
    async (b: BackupFile) => {
      await repo.clearActiveTimer()
      await repo.saveProfile(b.profile)
      for (const g of b.goals) await repo.addGoal(g)
      for (const x of b.sessions) await repo.addSession(x)
      for (const d of b.sessionDetails) await repo.saveSessionDetail(d)
      for (const p of b.preferences) await repo.addPreferences(p)
      for (const p of b.plans) await repo.addPlan(p)
      for (const x of b.savedSplits ?? []) await repo.addSavedSplit(x)
      for (const x of b.customExercises ?? []) await repo.addCustomExercise(x)
      for (const x of b.checkSetups ?? []) await repo.addCheckSetup(x)
      for (const x of b.checkResults ?? []) await repo.addCheckResult(x)
      await load()
    },
    [repo, load],
  )

  const discardTimer = useCallback(async () => {
    await repo.clearActiveTimer()
    setTimer(null)
  }, [repo])

  return {
    loading, loadError, profile, goals, sessions, timer, today, evaluation, pendingGoal,
    preferences, plan, details, nextDay, suggestions, variety, answerEasyWeek, answerSwaps, planStale, lastResult,
    clearLastResult: () => setLastResult(null),
    exportBackup, importBackup,
    customExercises, addCustomExercise, deleteCustomExercise,
    savedSplits, switchSplit, saveCurrentAsSplit, renameSavedSplit, deleteSavedSplit, buildDay,
    savePreferences, regeneratePlan, savePlanDays, acceptSuggestion, adjustDay, adjustExercise, setExerciseWeight, adjustContext, completeExercise, skipExercise, setWeight,
    setupGoal, changeGoal, startWorkout, pauseTimer, resumeTimer, finishTimer, discardTimer,
    checkResults, checkMoves, checkStatus, checkPrompt, startCheck, checkBeginTests, checkLog, checkNextTest,
  }
}
