import type { CheckResult, CheckSetup, CustomExercise, GoalVersion, PlanPreferences, PlanVersion, Profile, SavedSplit, Session, SessionDetail } from './types'

export interface BackupFile {
  app: 'streak'
  version: 1
  exportedAt: string
  profile: Profile
  goals: GoalVersion[]
  sessions: Session[]
  sessionDetails: SessionDetail[]
  preferences: PlanPreferences[]
  plans: PlanVersion[]
  /** Missing in backups made before saved splits existed. */
  savedSplits?: SavedSplit[]
  /** Missing in backups made before custom exercises existed. */
  customExercises?: CustomExercise[]
  /** Missing in backups made before fitness checks existed. */
  checkSetups?: CheckSetup[]
  checkResults?: CheckResult[]
}

export function buildBackup(data: Omit<BackupFile, 'app' | 'version' | 'exportedAt'>, now = new Date()): BackupFile {
  return { app: 'streak', version: 1, exportedAt: now.toISOString(), ...data }
}

/** Parses and sanity-checks a backup file. Throws an Error with a readable message. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a Streak backup.")
  }
  const b = raw as Partial<BackupFile> | null
  if (!b || b.app !== 'streak') throw new Error("That file isn't a Streak backup.")
  if (b.version !== 1) throw new Error('This backup was made by a newer version of the app.')
  const lists = ['goals', 'sessions', 'sessionDetails', 'preferences', 'plans'] as const
  for (const k of lists) if (!Array.isArray(b[k])) throw new Error('The backup file is damaged.')
  if (b.savedSplits !== undefined && !Array.isArray(b.savedSplits)) throw new Error('The backup file is damaged.')
  if (b.customExercises !== undefined && !Array.isArray(b.customExercises)) throw new Error('The backup file is damaged.')
  if (b.checkSetups !== undefined && !Array.isArray(b.checkSetups)) throw new Error('The backup file is damaged.')
  if (b.checkResults !== undefined && !Array.isArray(b.checkResults)) throw new Error('The backup file is damaged.')
  const profile = b.profile
  if (!profile || typeof profile.userId !== 'string' || typeof profile.deviceId !== 'string') throw new Error('The backup file is damaged.')
  // Everything must belong to the backup's user, so records can't be mixed in.
  const owned = (xs: { userId?: string }[]) => xs.every((x) => x && x.userId === profile.userId)
  if (!owned(b.goals!) || !owned(b.sessions!) || !owned(b.sessionDetails!) || !owned(b.preferences!) || !owned(b.plans!) || !owned(b.savedSplits ?? []) || !owned(b.customExercises ?? []) || !owned(b.checkSetups ?? []) || !owned(b.checkResults ?? [])) {
    throw new Error('The backup file is damaged.')
  }
  return b as BackupFile
}

export function backupFileName(now = new Date()): string {
  return `streak-backup-${now.toISOString().slice(0, 10)}.json`
}
