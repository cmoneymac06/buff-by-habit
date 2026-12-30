# Rank, streak and partners: agreed design (not built yet)

Status: the solo part is built (rank, streak multiplier, shields, achievements, Home and Progress screens). Partners are not built.

## Rank
- Rank is total XP. It never goes down. Levels have no cap.
- Eight titles (Starter, Regular, Committed, Strong, Iron, Relentless, Unbreakable, Legend), then a star every 25 levels. Names are placeholders.
- The screen shows the title and the number, e.g. "Iron · Level 23".

## Streak and multiplier
- The streak is a smaller line under the rank: "6-week streak · x1.5".
- Solo multiplier: x1.0 to x1.5, up 0.1 for each full week that hits the weekly number.
- Existing streaks carry over. The multiplier starts at what that streak has earned.
- Workout XP = 100 x multiplier, plus milestone XP.

## Shields
- Up to 3. Shown near the streak.
- A missed week uses a shield and the multiplier holds.
- With no shield, a miss steps the multiplier down two notches (x1.5 to x1.3). Floor is x1.0.
- A full week earns one shield back.

## Milestones
- Month, Quarter and Year become one-time achievements with bonus XP and a badge. They cannot be lost.

## Partners (built later, needs a backend)
Partners should be the biggest reward in the app.
- Multiplier cap with an active partner: starts at x2.5 (solo stays x1.5). Tune during testing.
- Shared shield: a partner can lend a shield to cover a missed week.
- Shared week bonus: both hit the weekly number, both get bonus XP.
- Partner-only titles and badges at the top of the ladder.
- Build for it now without showing it: the multiplier is a sum of parts (streak part + partner part, partner part is 0 today), and shields are a list with a source.
- No empty "Partner" slot in the UI until it works.

## Tabs (after the above)
Today, Progress (replaces Goals), Plan (Workouts), Me as settings only.
