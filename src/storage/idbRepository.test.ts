import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { IdbRepository } from './idbRepository'
import type { GoalVersion, PlanPreferences, PlanVersion, Session } from '../domain/types'

const meta = { userId: 'u1', deviceId: 'd1', createdAt: '2026-01-05T00:00:00Z' }
const session = (id: string, userId = 'u1'): Session => ({
  ...meta, userId, id, startedAt: '2026-01-05T10:00:00Z', endedAt: '2026-01-05T10:20:00Z', timezone: 'UTC',
  dateKey: '2026-01-05', plannedSeconds: 1200, elapsedSeconds: 1200, completed: true,
})

describe('IdbRepository', () => {
  it('round-trips profile, goals, sessions and the active timer', async () => {
    const repo = new IdbRepository('test-1')
    expect(await repo.getProfile()).toBeNull()
    await repo.saveProfile({ userId: 'u1', deviceId: 'd1', timezone: 'UTC', createdAt: meta.createdAt })
    expect((await repo.getProfile())!.userId).toBe('u1')

    const goal: GoalVersion = { ...meta, id: 'g1', effectiveFrom: '2026-01-05', plannedWeekdays: [0, 1, 2, 3, 4], minutesPerWorkout: 20 }
    await repo.addGoal(goal)
    expect(await repo.listGoals('u1')).toEqual([goal])

    await repo.addSession(session('s1'))
    await repo.addSession(session('s2'))
    await repo.addSession(session('x', 'other-user'))
    expect((await repo.listSessions('u1')).map((s) => s.id).sort()).toEqual(['s1', 's2'])

    expect(await repo.getActiveTimer()).toBeNull()
    const t = { sessionId: 's3', startedAtMs: 1, plannedSeconds: 1200, pausedTotalMs: 0, pausedAtMs: null }
    await repo.setActiveTimer(t)
    expect(await repo.getActiveTimer()).toEqual(t)
    await repo.clearActiveTimer()
    expect(await repo.getActiveTimer()).toBeNull()
  })

  it('treats sessions as immutable: re-adding an id does not overwrite', async () => {
    const repo = new IdbRepository('test-2')
    await repo.addSession(session('s1'))
    await repo.addSession({ ...session('s1'), elapsedSeconds: 1, completed: false })
    const [s] = await repo.listSessions('u1')
    expect(s.completed).toBe(true)
  })

  it('keeps private exercise detail apart from the session summary', async () => {
    const repo = new IdbRepository('test-3')
    await repo.addSession(session('s1'))
    await repo.saveSessionDetail({ sessionId: 's1', userId: 'u1', planVersionId: null, planDayId: null, focus: null, tooLight: false, exercises: [{ exerciseId: 'pushup', name: 'Pushups', sets: 3, reps: 15, unit: 'reps', status: 'done', bonusRound: 0 }] })
    expect((await repo.getSessionDetail('s1'))!.exercises[0].name).toBe('Pushups')
    expect(Object.keys((await repo.listSessions('u1'))[0])).not.toContain('exercises')
  })

  it('stores versioned preferences and plans per user', async () => {
    const repo = new IdbRepository('test-4')
    const prefs: PlanPreferences = { ...meta, id: 'pr1', equipment: ['pullup_bar'], level: 'intermediate', limitations: [], favorites: [], avoid: [] }
    const plan: PlanVersion = { ...meta, id: 'pl1', days: [], basis: { minutes: 20, daysPerWeek: 5 }, source: 'generated' }
    await repo.addPreferences(prefs)
    await repo.addPreferences({ ...prefs, userId: 'other', id: 'pr2' })
    await repo.addPlan(plan)
    await repo.addPlan({ ...plan, source: 'edited' }) // same id: immutable, ignored
    expect(await repo.listPreferences('u1')).toEqual([prefs])
    expect(await repo.listPlans('u1')).toEqual([plan])
  })

  it('lists session details by user', async () => {
    const repo = new IdbRepository('test-5')
    const d = (sessionId: string, userId: string) => ({ sessionId, userId, planVersionId: null, planDayId: null, focus: null, tooLight: false, exercises: [] })
    await repo.saveSessionDetail(d('a', 'u1'))
    await repo.saveSessionDetail(d('b', 'u2'))
    expect((await repo.listSessionDetails('u1')).map((x) => x.sessionId)).toEqual(['a'])
  })

  it('upgrades a version 1 database without losing data', async () => {
    const { openDB } = await import('idb')
    const v1 = await openDB('test-6', 1, {
      upgrade(db) {
        db.createObjectStore('profile', { keyPath: 'key' })
        db.createObjectStore('goals', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessionDetails', { keyPath: 'sessionId' })
        db.createObjectStore('activeTimer', { keyPath: 'key' })
      },
    })
    await v1.add('sessions', session('old'))
    await v1.put('sessionDetails', { sessionId: 'old', userId: 'u1', exercises: [] })
    v1.close()
    const repo = new IdbRepository('test-6')
    expect((await repo.listSessions('u1')).map((s) => s.id)).toEqual(['old'])
    expect((await repo.listSessionDetails('u1')).map((s) => s.sessionId)).toEqual(['old'])
  })

  it('stores saved splits per user and upgrades a version 2 database', async () => {
    const { openDB } = await import('idb')
    const v2 = await openDB('test-7', 2, {
      upgrade(db) {
        db.createObjectStore('profile', { keyPath: 'key' })
        db.createObjectStore('goals', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('sessionDetails', { keyPath: 'sessionId' }).createIndex('byUser', 'userId')
        db.createObjectStore('activeTimer', { keyPath: 'key' })
        db.createObjectStore('preferences', { keyPath: 'id' }).createIndex('byUser', 'userId')
        db.createObjectStore('plans', { keyPath: 'id' }).createIndex('byUser', 'userId')
      },
    })
    await v2.add('sessions', session('old'))
    v2.close()
    const repo = new IdbRepository('test-7')
    expect((await repo.listSessions('u1')).map((s) => s.id)).toEqual(['old'])
    const split = { ...meta, id: 'sp1', splitId: 'sp1', name: 'Mine', days: [] }
    await repo.addSavedSplit(split)
    await repo.addSavedSplit(split)
    await repo.addSavedSplit({ ...split, id: 'sp2', splitId: 'sp2', userId: 'other' })
    expect(await repo.listSavedSplits('u1')).toEqual([split])
  })
})
