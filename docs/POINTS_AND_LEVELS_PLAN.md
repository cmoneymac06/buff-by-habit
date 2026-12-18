# Points, levels and milestones: plan (not started)

Status: design only. Nothing here is built. The app today still uses the older model (permanent XP and level, plus Week/Month/Quarter/Year tiers with hearts). This plan replaces it when we are ready, and it should be tested with real use first.

## Principles
- **Day streak is the big number.** It counts days, ticks up easily and is the fun counter. It does not feed the level directly.
- **One number matters: points.** Level comes from points. Simple and clear.
- **Week / Month / Quarter / Year are big point awards,** not separate ranks. They exist as milestone runs with hearts, and finishing one gives a large bonus.
- **Nothing you earned disappears.** Level can show faded, but the permanent shelf stays.
- Everything stays derived from history (sessions, goals, events). Penalties are just negative entries in the same list. No stored counters.

## Where points come from
- Each completed workout (base points x multiplier; extra days get the extra-day bonus), as now.
- Milestone awards when a run is completed: Week, Month, Quarter, Year (large, not multiplied).
- Later: partner streak milestones, partner challenges, challenge wins.

## Where points are lost
- **Misses inside your hearts cost little or nothing.** Hearts are the buffer.
- **When a run breaks** (it runs out of hearts), a bigger point penalty lands. Longer runs cost more.
- Penalties are priced **relative to the level** (a share of the points in the current level band), so they hurt the same at level 2 and level 40.
- A **cap on loss per week**, so one bad stretch can't erase a month of work.
- **Freeze, pause and injury mode block point loss** entirely for the days they cover.
- Partner penalties hit only the **partnership's own level**, never your personal points.

## Levels, checkpoints and the faded state
- Level = the highest level mark your points have reached.
- **If points fall below your level's mark, you keep the level but it shows faded**: a slightly transparent badge with a line like "320 points to restore". Earning points fills the gap first; when you pass the mark the badge goes solid.
- To advance, your points must pass the next level's mark.
- **Floor on points (the fix for endless falling):** points cannot fall more than one level's worth below your current level's mark. So a long break costs at most about one level of effort to repair, and you never need to rebuild from zero. The level stays faded for the whole time.
- Open: is the floor exactly one level of points, or a percentage? Tune in config.
- Open: should the level itself ever drop (e.g. only at checkpoint levels every 5)? Current decision: no, the level stays and only fades.

## Hearts
- **Hearts stay.** They decide when a run resets, they read at a glance, and they tell you how many misses you can afford.
- **Show fewer.** Goals tab shows your level, and the one run you are working toward with its hearts. Other runs live inside the detail sheet.

## Permanent shelf (never lost)
- Highest level reached.
- Counts of Weeks, Months, Quarters and Years completed.
- Partnership badges (see FRIENDS_PLAN.md).

## Transparency
Every point change has a plain line in history: "+400 Month complete", "-40 missed Thursday". A drop with no explanation would feel like a bug.

## Config (all tunable in src/domain/config.ts)
Penalty size per miss and per broken run, level-relative pricing, weekly loss cap, floor distance, multiplier cap, hearts per run, level curve.

## Build order (when we start)
1. Add a points ledger that includes negative entries, with floor and weekly cap, derived from history. Tests first.
2. Level from points with the faded state, and the "points to restore" line.
3. Move Week/Month/Quarter/Year to point milestones; keep hearts on the active run only.
4. Connect freeze, pause and injury mode so they block penalties.
5. Add the permanent shelf and the history lines.
6. Tune numbers by using the app for a few weeks before partners go in.

## Open questions
1. Exact penalty sizes and the loss cap.
2. Floor as one level of points, or a percentage?
3. Should the multiplier cap be a hard number (e.g. 3.0x) or taper?
4. Should extra days count more as the streak lengthens?
5. Names and art for levels (themes discussed: Fire, Forge, Growth, Belts, Creature).
