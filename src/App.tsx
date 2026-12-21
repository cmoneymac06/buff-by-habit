import { useState } from 'react'
import { levelInfo } from './domain/xp'
import { useApp } from './state/useApp'
import { useMilestoneQueue } from './state/useMilestones'
import { RestoreButton } from './ui/Backup'
import { CheckScreen, CheckStart } from './ui/Check'
import { askNotifyPermission } from './ui/feedback'
import { Celebration } from './ui/Celebration'
import { Goals } from './ui/Goals'
import { Intro } from './ui/Intro'
import { Home } from './ui/Home'
import { Me } from './ui/Me'
import { PlanScreen } from './ui/PlanScreen'
import { PrefsForm } from './ui/PrefsForm'
import { ReadyScreen } from './ui/Ready'
import { GoalForm } from './ui/Setup'
import { CompletionScreen, TimerScreen } from './ui/Timer'

type Tab = 'home' | 'goals' | 'workouts' | 'me'
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'goals', label: 'Goals' },
  { id: 'workouts', label: 'Workouts' },
  { id: 'me', label: 'Me' },
]
const SKIP_KEY = 'streak.planSkipped'
const INTRO_KEY = 'streak.introSeen'

export default function App() {
  const app = useApp()
  const [tab, setTab] = useState<Tab>('home')
  const [showTimer, setShowTimer] = useState(false)
  const [ready, setReady] = useState<{ dayId?: string } | null>(null)
  const [planSkipped, setPlanSkipped] = useState(() => {
    try { return localStorage.getItem(SKIP_KEY) === '1' } catch { return false }
  })
  const [introSeen, setIntroSeen] = useState(() => {
    try { return localStorage.getItem(INTRO_KEY) === '1' } catch { return false }
  })
  const [replayIntro, setReplayIntro] = useState(false)
  const [checkSetup, setCheckSetup] = useState(false)
  const finishIntro = () => {
    try { localStorage.setItem(INTRO_KEY, '1') } catch { /* ignore */ }
    setIntroSeen(true)
    setReplayIntro(false)
  }
  const ev = app.evaluation
  const { pending, markSeen } = useMilestoneQueue(ev.milestones, !app.loading && ev.hasGoal)

  if (app.loadError) {
    return (
      <div className="app"><main><div className="card">
        <h2>Can't save data here</h2>
        <p className="muted">This browser blocked local storage, so Streak can't keep your workouts. Try opening it in a normal (non-private) browser tab.</p>
      </div></main></div>
    )
  }
  if (app.loading) return <div className="app"><p className="muted center">Loading…</p></div>

  if (!app.profile || app.goals.length === 0) {
    if (!introSeen) return <Intro last="Set my goal" onDone={finishIntro} />
    return (
      <div className="app">
        <header><h1>Streak</h1></header>
        <main>
          <GoalForm
            title="Set your goal"
            intro="Pick the days you plan to work out and how long each workout is. The full timer has to finish for a day to count."
            submitLabel="Start building the habit"
            onSubmit={(days, minutes) => app.setupGoal(days, minutes)}
          />
          <div className="center" style={{ marginTop: 14 }}><RestoreButton app={app} label="Already have a backup? Restore it" /></div>
        </main>
      </div>
    )
  }

  if (!app.plan && !planSkipped) {
    return (
      <div className="app">
        <header><h1>Streak</h1></header>
        <main>
          <PrefsForm
            title="Build your workout plan"
            intro="Tell me what you have and what you're comfortable with. I'll build a rotation of workouts sized to your goal."
            submitLabel="Build my plan"
            onSubmit={(p) => app.savePreferences(p)}
            onSkip={() => { try { localStorage.setItem(SKIP_KEY, '1') } catch { /* ignore */ } setPlanSkipped(true) }}
          />
        </main>
      </div>
    )
  }

  const timerOpen = showTimer || !!app.timer
  const level = levelInfo(ev.xp)
  const begin = async (timerOnly: boolean, dayId?: string) => {
    setReady(null)
    askNotifyPermission()
    await app.startWorkout({ timerOnly, dayId })
    setShowTimer(true)
  }
  // A workout with exercises gets a "get ready" screen first. The clock starts on Start.
  const start = async (timerOnly: boolean, dayId?: string) => {
    const day = (dayId && app.plan?.days.find((d) => d.id === dayId)) || app.nextDay
    if (timerOnly || !day) return begin(timerOnly, dayId)
    setReady({ dayId: day.id })
  }
  const readyDay = ready ? app.plan?.days.find((d) => d.id === ready.dayId) : undefined

  // Overlays, in priority order: the workout, its result, then milestone celebrations.
  const showCompletion = !!app.lastResult
  const celebrating = !timerOpen && !showCompletion && pending.length > 0
  const first = pending[0]
  const xpBefore = ev.xp - pending.reduce((sum, m) => sum + m.xp, 0)

  return (
    <div className="app">
      <header className="topbar">
        <h1>Streak</h1>
        <button className="chip-level" onClick={() => setTab('goals')} aria-label="Level">
          Lv {level.level}
        </button>
      </header>
      <main>
        {tab === 'home' && <Home app={app} onStart={() => start(false)} onOpenPlan={() => setTab('workouts')} onCheck={() => setCheckSetup(true)} />}
        {tab === 'goals' && <Goals app={app} onCheck={() => setCheckSetup(true)} />}
        {tab === 'workouts' && <PlanScreen app={app} onTimerOnly={() => start(true)} onStartDay={(id) => start(false, id)} />}
        {tab === 'me' && <Me app={app} onShowIntro={() => setReplayIntro(true)} />}
      </main>
      <nav>
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>
      {readyDay && !timerOpen && (
        <ReadyScreen day={readyDay} minutes={ev.goal?.minutesPerWorkout ?? 20} easy={app.variety.easyWeek} onStart={() => void begin(false, readyDay.id)} onBack={() => setReady(null)} />
      )}
      {replayIntro && <Intro last="Done" onDone={finishIntro} />}
      {checkSetup && !timerOpen && <CheckStart app={app} onClose={() => setCheckSetup(false)} />}
      {timerOpen && !showCompletion && (app.timer?.check ? <CheckScreen app={app} onClose={() => setShowTimer(false)} /> : <TimerScreen app={app} onClose={() => setShowTimer(false)} />)}
      {showCompletion && <CompletionScreen app={app} onClose={() => setShowTimer(false)} />}
      {celebrating && first && (
        <Celebration key={first.id} milestone={first} xpBefore={xpBefore} streakDays={ev.streakDays} onDone={() => markSeen(first.id)} />
      )}
    </div>
  )
}
