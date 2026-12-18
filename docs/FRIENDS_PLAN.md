# Friends and partners: plan (not started)

Status: planning only. Nothing here is built. Decisions below are the owner's unless marked **Open**.

## What it is
Pairs first, groups later. Two people become **partners**. Each keeps their own goal and schedule. When **both hit their own weekly plan**, the partnership's streak grows. Partnership milestones give both people bonus XP.

## Decisions made
1. **What a friend sees:** your level, your profile, and the partner streak. Also your weekly schedule (which days you plan to train and which are done), so partners can encourage each other. Not workout details.
2. **Partner streak rule:** a week counts only if both partners hit their own weekly quota. Quotas can differ (4 days vs 5 days).
3. **When a partner misses:** the partner streak resets to 0. The person who missed also loses their own streak (the existing rules already do this). The other person's individual streak is untouched. Partnership badges/levels are kept, like individual checkmarks, unless misses pile up (see Open).
4. **Pairs first, groups later.** Backend: Supabase (to be set up when we get there).
5. **Streak feel:** like a Snapchat streak: a number that grows, shown on both phones, scary to lose.

## Partnership progression
- **Partner streak** counts consecutive weeks where both hit quota. (Snapchat counts days; weeks fit this app's weekly rule. **Open:** also show total partner workouts, for a day-level feel?)
- **Partnership levels / badges** come at streak milestones, e.g. 2, 4, 8, 13, 26, 52 weeks. Names and art undecided; same shape as the individual tiers.
- **Permanent vs current:** badges and levels earned are kept. Only the current streak resets.
- **Lives for the partnership (Open):** mirror the individual hearts so one bad week doesn't wipe a level. Default proposal: levels are never lost, only the current streak resets, which is simpler and kinder. The "misses too many in a row" idea would be a later tuning rule.
- **Bonus to individual XP:** while the partner streak is alive, each person's XP multiplier gets a bonus that grows with partnership level (e.g. +0.1 per level, capped). Plus a one-off XP award at each partnership milestone. All values live in `src/domain/config.ts` next to the tier settings so they're easy to tune.

## What gets shared (privacy)
Shared with a partner, and nothing else:
- display name, level and title
- this week's plan: planned days and which are done
- partner streak and partnership level
Never shared: exercises, reps, sets, plans, preferences, backups. The app already keeps workout detail separate from the shareable session summary, so this boundary exists.

## Build phases (each testable with 1-2 friends before the next)
1. **Accounts and sync, no social features.** Sign-in (email/Google/Apple), upload/download of records. Doubles as real backup and phone-to-phone transfer. Biggest piece; the data model (immutable sessions, versioned records, UUIDs) was built for it.
2. **Partner link.** Invite by link or code, accept/decline, remove/block. Partner sees name, level, weekly schedule, done-today.
3. **Partner streak and levels.** Computed from both people's sessions and goals. Keep it derived (never a stored counter), same as the individual streaks.
4. **Bonus XP from partnership.** One new multiplier in the XP calculation plus milestone awards.
5. **Nudges and notifications.** "Sam finished today, you haven't." Needs web push (works on installed home-screen apps, iPhone 16.4+) and a server to send it.
6. **Challenges.** Small records with a rule, dates and a result computed from sessions (e.g. most workouts this week).
7. **Groups / journeys.** Same ideas with more than two people.

## Rules to keep (from the current architecture)
- Sessions stay immutable events; streaks, XP and levels stay derived, never stored.
- The partner streak is computed by pure functions in `src/domain/`, with no I/O.
- UI talks to storage only through the `Repository` interface; sync is a second implementation behind it.
- Every record has id, userId, deviceId, createdAt.

## Backend notes (Supabase, later)
- Tables: profiles, partnerships, shared session summaries, shared weekly schedules, challenges.
- Row-level security so a user can read only their own rows and their partner's shared rows.
- Free tier covers testing; expect roughly $0-25/month at small scale.
- Anti-cheat: partner bonuses invite faking. A simple server check that a session's timing is plausible is enough for friends.
- Account deletion and a way to leave a partnership must exist from day one.

## Open questions
1. Partnership lives: levels never lost (proposed) or hearts like individual tiers?
2. Partner streak in weeks only, or also show a day-level number?
3. How big is the XP bonus, and does it cap?
4. What happens when one partner pauses (injury, travel)? A shared "pause week" might be needed.
5. Partnership names, badge art, and whether partners can set a shared goal.
6. What happens to a partnership when one person deletes their account.
