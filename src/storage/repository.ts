import type { ActiveTimer, CheckResult, CheckSetup, CustomExercise, GoalVersion, PlanPreferences, PlanVersion, Profile, SavedSplit, Session, SessionDetail } from '../domain/types'

/**
 * Storage boundary. The app only talks to this interface, so a remote /
 * synced implementation can replace or wrap the local one later without
 * touching UI or domain code.
 */
export interface Repository {
  getProfile(): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>

  listGoals(userId: string): Promise<GoalVersion[]>
  addGoal(g: GoalVersion): Promise<void>

  listSessions(userId: string): Promise<Session[]>
  /** Sessions are immutable: adding an existing id is a no-op. */
  addSession(s: Session): Promise<void>

  getSessionDetail(sessionId: string): Promise<SessionDetail | null>
  listSessionDetails(userId: string): Promise<SessionDetail[]>
  saveSessionDetail(d: SessionDetail): Promise<void>

  /** Versioned, immutable: the latest by createdAt wins. */
  listPreferences(userId: string): Promise<PlanPreferences[]>
  addPreferences(p: PlanPreferences): Promise<void>
  listPlans(userId: string): Promise<PlanVersion[]>
  addPlan(p: PlanVersion): Promise<void>
  /** Versioned, immutable: the latest per splitId wins (see currentSavedSplits). */
  listSavedSplits(userId: string): Promise<SavedSplit[]>
  addSavedSplit(s: SavedSplit): Promise<void>

  /** Versioned, immutable: the latest per exerciseId wins (see currentCustomExercises). */
  listCustomExercises(userId: string): Promise<CustomExercise[]>
  addCustomExercise(x: CustomExercise): Promise<void>

  /** Versioned, immutable: the latest by createdAt wins. */
  listCheckSetups(userId: string): Promise<CheckSetup[]>
  addCheckSetup(s: CheckSetup): Promise<void>
  listCheckResults(userId: string): Promise<CheckResult[]>
  addCheckResult(r: CheckResult): Promise<void>

  getActiveTimer(): Promise<ActiveTimer | null>
  setActiveTimer(t: ActiveTimer): Promise<void>
  clearActiveTimer(): Promise<void>
}
