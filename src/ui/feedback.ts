import { useEffect } from 'react'
import { remainingSeconds } from '../domain/timer'
import type { ActiveTimer } from '../domain/types'

/** Keeps the screen on while `active`. Silently does nothing if unsupported. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request('screen')
        if (cancelled) void l.release()
        else lock = l
      } catch {
        /* not allowed (e.g. low battery) — ignore */
      }
    }
    const onVisible = () => document.visibilityState === 'visible' && void acquire()
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}

/** Three short beeps plus a vibration. Both are best-effort. */
export function celebrate() {
  try {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200, 100, 400])
    const Ctx = window.AudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    ;[0, 0.25, 0.5].forEach((delay, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 660 + i * 220
      gain.gain.setValueAtTime(0.2, ctx.currentTime + delay)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + delay)
      osc.stop(ctx.currentTime + delay + 0.22)
    })
  } catch {
    /* ignore */
  }
}

/** Bigger celebration for milestones: more notes for bigger tiers. */
export function fanfare(power: number) {
  try {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([120, 60, 120, 60, 300])
    const Ctx = window.AudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const notes = [523, 659, 784, 1047, 1319, 1568].slice(0, 2 + power)
    notes.forEach((f, i) => {
      const t0 = ctx.currentTime + i * 0.14
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = f
      gain.gain.setValueAtTime(0.18, t0)
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t0)
      osc.stop(t0 + 0.5)
    })
  } catch {
    /* ignore */
  }
}

/** Asks once (from a tap on Start) to show an alert when the workout ends while the app is in the background. */
export function askNotifyPermission() {
  try {
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
  } catch {
    /* ignore */
  }
}

async function notifyDone() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
    const reg = await navigator.serviceWorker?.getRegistration()
    const opts = { body: 'Open Streak to log it and keep your streak.', tag: 'streak-done', icon: 'icon-192.png' }
    if (reg) await reg.showNotification('Workout done!', opts)
    else new Notification('Workout done!', opts)
  } catch {
    /* ignore */
  }
}

/** While a timer runs (not paused), alerts when it ends if the app is in the background. Best effort: phones may pause background pages. */
export function useDoneAlert(timer: ActiveTimer | null) {
  useEffect(() => {
    if (!timer || timer.pausedAtMs !== null) return
    const id = setTimeout(() => void notifyDone(), remainingSeconds(timer, Date.now()) * 1000)
    return () => clearTimeout(id)
  }, [timer])
}
