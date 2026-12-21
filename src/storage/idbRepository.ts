import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { ActiveTimer, CheckResult, CheckSetup, CustomExercise, GoalVersion, PlanPreferences, PlanVersion, Profile, SavedSplit, Session, SessionDetail } from '../domain/types'
import type { Repository } from './repository'

interface StreakDB extends DBSchema {
  profile: { key: string; value: Profile & { key: 'me' } }
  goals: { key: string; value: GoalVersion; indexes: { byUser: string } }
  sessions: { key: string; value: Session; indexes: { byUser: string } }
  sessionDetails: { key: string; value: SessionDetail; indexes: { byUser: string } }
  preferences: { key: string; value: PlanPreferences; indexes: { byUser: string } }
  plans: { key: string; value: PlanVersion; indexes: { byUser: string } }
  savedSplits: { key: string; value: SavedSplit; indexes: { byUser: string } }
  customExercises: { key: string; value: CustomExercise; indexes: { byUser: string } }
  checkSetups: { key: string; value: CheckSetup; indexes: { byUser: string } }
  checkResults: { key: string; value: CheckResult; indexes: { byUser: string } }
  activeTimer: { key: string; value: ActiveTimer & { key: 'active' } }
}

export const DB_NAME = 'streak-app'
export const DB_VERSION = 5

export function openStreakDb(name = DB_NAME): Promise<IDBPDatabase<StreakDB>> {
  return openDB<StreakDB>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore('profile', { keyPath: 'key' })
        db.createObjectStore('goals', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessionDetails', { keyPath: 'sessionId' })
        db.createObjectStore('activeTimer', { keyPath: 'key' })
      }
      if (oldVersion < 2) {
        tx.objectStore('sessionDetails').createIndex('byUser', 'userId')
        db.createObjectStore('preferences', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('plans', { keyPath: 'id' }).createIndex('byUser', 'userId')
      }
      if (oldVersion < 3) {
        db.createObjectStore('savedSplits', { keyPath: 'id' }).createIndex('byUser', 'userId')
      }
      if (oldVersion < 4) {
        db.createObjectStore('customExercises', { keyPath: 'id' }).createIndex('byUser', 'userId')
      }
      if (oldVersion < 5) {
        db.createObjectStore('checkSetups', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('checkResults', { keyPath: 'id' }).createIndex('byUser', 'userId')
      }
    },
  })
}

export class IdbRepository implements Repository {
  private db: Promise<IDBPDatabase<StreakDB>>
  constructor(name = DB_NAME) {
    this.db = openStreakDb(name)
  }

  async getProfile() {
    const row = await (await this.db).get('profile', 'me')
    if (!row) return null
    const { key: _key, ...p } = row
    return p
  }
  async saveProfile(p: Profile) {
    await (await this.db).put('profile', { ...p, key: 'me' })
  }

  async listGoals(userId: string) {
    return (await this.db).getAllFromIndex('goals', 'byUser', userId)
  }
  async addGoal(g: GoalVersion) {
    await (await this.db).add('goals', g).catch(ignoreConstraint)
  }

  async listSessions(userId: string) {
    return (await this.db).getAllFromIndex('sessions', 'byUser', userId)
  }
  async addSession(s: Session) {
    await (await this.db).add('sessions', s).catch(ignoreConstraint)
  }

  async getSessionDetail(sessionId: string) {
    return (await (await this.db).get('sessionDetails', sessionId)) ?? null
  }
  async listSessionDetails(userId: string) {
    return (await this.db).getAllFromIndex('sessionDetails', 'byUser', userId)
  }
  async saveSessionDetail(d: SessionDetail) {
    await (await this.db).put('sessionDetails', d)
  }

  async listPreferences(userId: string) {
    return (await this.db).getAllFromIndex('preferences', 'byUser', userId)
  }
  async addPreferences(p: PlanPreferences) {
    await (await this.db).add('preferences', p).catch(ignoreConstraint)
  }
  async listPlans(userId: string) {
    return (await this.db).getAllFromIndex('plans', 'byUser', userId)
  }
  async addPlan(p: PlanVersion) {
    await (await this.db).add('plans', p).catch(ignoreConstraint)
  }

  async listSavedSplits(userId: string) {
    return (await this.db).getAllFromIndex('savedSplits', 'byUser', userId)
  }
  async addSavedSplit(s: SavedSplit) {
    await (await this.db).add('savedSplits', s).catch(ignoreConstraint)
  }

  async listCustomExercises(userId: string) {
    return (await this.db).getAllFromIndex('customExercises', 'byUser', userId)
  }
  async addCustomExercise(x: CustomExercise) {
    await (await this.db).add('customExercises', x).catch(ignoreConstraint)
  }

  async listCheckSetups(userId: string) {
    return (await this.db).getAllFromIndex('checkSetups', 'byUser', userId)
  }
  async addCheckSetup(s: CheckSetup) {
    await (await this.db).add('checkSetups', s).catch(ignoreConstraint)
  }
  async listCheckResults(userId: string) {
    return (await this.db).getAllFromIndex('checkResults', 'byUser', userId)
  }
  async addCheckResult(r: CheckResult) {
    await (await this.db).add('checkResults', r).catch(ignoreConstraint)
  }

  async getActiveTimer() {
    const row = await (await this.db).get('activeTimer', 'active')
    if (!row) return null
    const { key: _key, ...t } = row
    return t
  }
  async setActiveTimer(t: ActiveTimer) {
    await (await this.db).put('activeTimer', { ...t, key: 'active' })
  }
  async clearActiveTimer() {
    await (await this.db).delete('activeTimer', 'active')
  }
}

/** Adding an existing immutable record is fine: ignore ConstraintError. */
function ignoreConstraint(e: unknown) {
  if ((e as { name?: string })?.name !== 'ConstraintError') throw e
}
