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

## Decisions, round 2
- **Streaks vs levels:** a partner streak can simply end. Partnership levels/badges are kept, but **repeated broken streaks take levels away**, like lives on the individual tiers. Exact rule is tunable (proposal: lose one level after 3 breaks within 13 weeks).
- **When one partner breaks:** their own individual streak and the partner streak are lost. The other partner's individual streak stays intact.
- **XP bonus size:** undecided until the individual bonus is fully tuned. It will have a **cap**.
- **Deleted accounts:** the partnership becomes a **headstone**: a marker showing both names, dates, the final streak and the highest level reached. It is inactive, earns nothing and can't be revived. The remaining person can keep it or delete it.

## Breaks, injury and travel (needs its own design)
Principle: reward long streaks with tools to protect them, and make real injury a supported state rather than a punishment. Keep it honest-system with caps, not verification.
1. **Streak freeze (earned).** Awarded at milestones (e.g. each Month checkmark). Holds at most 2. Covers one missed workout in a week, so it cancels one miss/life. Used by the person, visible to the partner as "freeze used".
2. **Recovery mode (injury).** An injury button in Me. It asks: what is hurt (shoulders / wrists / knees / back / other / sick), and how long (1-8 weeks). The plan is rebuilt around it using the existing "go easy on" joints, so workouts continue (still a full timer, still counts). Options: the unaffected half of the body, mobility/rehab-style moves, or a shorter timer. Streaks keep going. Checks in weekly: "still recovering?" and ends early or extends.
3. **Pause (can't train at all).** For serious injury, illness or emergencies. Quota is waived, streaks are held (not grown, not broken). Capped (e.g. 2 weeks at a time, a few per year) so it can't be abused. If the cap runs out, the normal rules apply. A partner sees "recovering" and the partner streak is held too; the partner is not penalised.
4. **Travel.** Already mostly covered: the no-equipment plan works anywhere. Add a quick "travelling" switch that swaps to bodyweight for N days, no quota change.
5. Partner side: pause/recovery status is visible to the partner (they chose to be partners), and either partner can propose a shared pause.

## Open questions
1. Exact rule for losing partnership levels, and the XP bonus cap.
2. Freeze and pause allowances (how many, how earned, how long).
3. Recovery mode: how much of the workout library needs rehab-style moves, and who vets them (these should be safe, generic and not medical advice).
4. Partner streak in weeks only, or also show a day-level number?
5. Partnership names, badge art, shared goals.
6. Headstone wording and look (tone: light, not morbid).
