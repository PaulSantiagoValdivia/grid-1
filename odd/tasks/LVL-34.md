# LVL-34: one floor of an existing building stands at its level without a gap note

## Outcome

- A plan with one floor only, at level 3 (with or without an elevation), is read as one floor of
  an existing building, surveyed alone. `grid check` raises no `plan/level-gap` for it: the floor
  stands at the elevation it states, or at its own level's datum, and nothing says a floor is
  missing below it.
- A plan with several floors still gets the note when a level is skipped and a floor past the gap
  states no elevation (an ICU's third floor beside a ground floor and a first floor, say).
- The guide's floor line shows `elevation <m>`, so a mezzanine at 6.5 m is written
  `floor lounge "Lounge" level 1 elevation 6.5` and not put on the ground floor.

## Design

- `packages/floorplan/src/geometry/levels.ts`, `levelGaps`: a plan of one floor has nothing below
  it to be missing, so it is returned from before any run is worked out. A lone floor's level is
  its label and its elevation (stated or not) is where it stands.
- `packages/cli/src/guide/guide.ts` and `docs/agent-guide.md`: the floor line in "Writing rooms"
  takes `[elevation <m>]`, with one sentence on a lone upper floor. The text of the guide line
  stays one sentence per bullet, so the own-words count does not move.
- `docs/plan-file.md`: the sentence on `plan/level-gap` says a lone floor is not reported.
- The loaded plan is never changed: the check reads the floors it is given.
- No new number, so no tolerance.

## Done

- `levels.test.ts`: a lone level-3 floor, with and without an elevation, gives no
  `plan/level-gap`; two floors with a skipped level still do. The old lone-flat test is changed
  to the new reading.
- A guide test shows `elevation` on the floor line.
- `npm run typecheck`, `npm run lint`, `npm run build`, vitest on the folders changed plus the
  ownWords, tolerances and contract tests.
