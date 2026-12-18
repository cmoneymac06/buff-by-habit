# Streak — habit-building workout app

Goal: build a consistent workout habit (e.g. 20 min, 5 days/week) with streaks that
compound into rewards. Misses only break the streak tier you are currently building.

## Decisions
- Web app / installable PWA, local-first (IndexedDB). Backend comes with Journeys.
- A day counts only when the **full timer** finishes.
- Calendar weeks (Mon–Sun). You pick planned workout days; quota = number of planned days,
  but any N distinct days in the week satisfy it (swap freely).
- **Miss** = quota minus distinct workout days at the end of a finished week.
- Tiers: Week, Month (4w), Quarter (13w), Year (52w). Reset thresholds (misses in the
  current window): 1 / 3 / 6 / 12. All tunable in `src/domain/config.ts`.
- Completions, XP and level are permanent; only the in-progress streak resets.
- XP per workout day = 100 × multiplier (1 + week .2 + month .3 + quarter .5 + year 1.0);
  days beyond the quota ×1.25. First completed session per day only.
- Goal changes apply from next Monday; goal history is versioned.

## Sync-ready rules (keep these as the app grows)
1. Sessions are immutable events; streaks/XP/levels are derived, never stored.
2. `src/domain/*` is pure (no I/O, clock or timezone math) so a server can run it.
3. Every record has UUID `id`, `userId`, `deviceId`, `createdAt`.
4. Goals are versioned with `effectiveFrom`.
5. Days are `DateKey` strings computed in the user's timezone when the event happens.
6. Private detail (`SessionDetail`, exercises) is stored apart from the shareable `Session`.
7. UI talks to storage only through the `Repository` interface.

## Guided workouts (design)
- Inputs: equipment, fitness level, favorite exercises, avoid list, limitations (knees/wrists/shoulders/back).
- Exercise library tagged by focus (push/legs/pull/core), equipment, difficulty, joint stress.
- Generator: 4+ days/week → rotating focus days (push, legs, pull, core, mixed); ≤3 days → full-body
  variants. Sized to ~80% of the workout length so there is slack. Rotation is a **queue**, not tied to
  weekdays: swapping days never skips a focus ("next up").
- Each exercise is one tap: **Done** (or Skip). Segmented progress bar + current-exercise card +
  upcoming list + pace indicator (ahead/on/behind).
- **The timer is still the rule.** If the plan finishes early, bonus rounds run until the timer ends,
  then the app says the plan was too light. Unfinished exercises are logged as skipped; the day still counts.
- Progression (auto-suggested, user accepts): after a too-light session, or two fully-done sessions of
  the same day, bump reps (+2, or +5 s for holds) up to a cap, then add a set.
- Plans, preferences and per-session results are versioned/immutable records (sync-ready).

## Roadmap
1. **MVP (done):** goal + planned days, timestamp-based timer (survives lock/reload, wake lock,
   limited pause), history, streak engine for all four tiers, XP/levels, PWA, tests.
2. **Workouts (in progress):** library, generator, plan editing, guided mode, bonus rounds, progression.
3. **Polish:** reminders, heatmap/stats, streak freezes, unlockable themes and titles.
4. **Journeys:** accounts + backend (e.g. Supabase), small-group co-op journeys, per-member
   goals, shared group challenges, encouragement/nudges, accountability.
   Open: what partners can see (default: streak status only).
