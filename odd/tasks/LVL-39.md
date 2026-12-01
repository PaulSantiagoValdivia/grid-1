# LVL-39: a ramp end at a stated level, the ground or a named street point

## Outcome

A ramp can end somewhere that is not a floor. Today each end of a ramp names a floor and takes that
floor's level, so a car park entrance that starts on a footway 0.30 m above the ground floor has to
name a floor at 0.30 m. People write a floor just to hold that level, and that floor, being the
nearest to the ground, is taken as the ground floor: the ramp is measured from the wrong level
(8.4 % instead of 9.2 %) and every real floor then reports that no stair joins it to the ground floor.

When this is done:

- each end of a ramp may state its level instead of reading it from its floor: `fromLevel` and
  `toLevel` (metres, from the ground floor's floor level, as a floor's `elevation`), `fromGround`
  and `toGround` (the ground's level at that end of the middle line), or `fromPoint` and `toPoint`
  (the name of a spot level of the site's ground, its `label`, a kerb or a street point). The end's
  `from` or `to` still names the floor the end is drawn on, so a ramp from a footway to the ground
  floor no longer needs a floor of its own, and its rise and slope come from the stated level.
- a ramp whose two ends are on one floor is allowed when an end states its own level.
- a floor that holds nothing but a level, and that a ramp joins, is questioned
  (`plan/ramp-level-only-floor`, a warning) and is never taken as the ground floor, so the real
  floors keep their stair notes and their ground.
- a point name no spot level has leaves the ramp out (`plan/ramp-unknown-point`).
- `grid_add_ramp` takes `from_level`/`to_level`... in the tool's own names: `fromLevel`, `toLevel`,
  `fromPoint`, `toPoint` (the word `ground` for the ground).

A ramp that states none of these reads exactly as before.

## Design

- `types/floorplan.ts` (C29, one more optional field set, no new convention): `RampSchema` gains
  `fromLevel`, `toLevel`, `fromGround`, `toGround`, `fromPoint`, `toPoint`; at most one per end. A
  spot level gains an optional `label`.
- `geometry/parking.ts`: `planRamps` reads each end's level through one function: the stated
  level, else the named spot level, else the ground (`groundSurface` at the end of the middle line,
  else `site.ground`, else 0), else its floor's level. `RampEnd` records where the level came from.
  `rampFault` allows one floor at both ends when an end states its level. New issues above.
- `geometry/floors.ts`: `floorsHoldingOnlyALevel` lists the floors that hold no wall, room, fixture,
  column or bay and that a ramp joins; `geometry/ground.ts` leaves them out when it picks the
  ground floor (`groundLevel`, `buildingGrounds`) unless a building has no other floor.
- `cli/src/edit/parking.ts` and `mcp/parkingTools.ts`: `grid_add_ramp` takes the four arguments; the
  rooms text layout (`layRamp`) is left as it is and the ends are put on the ramp it lays out, which
  is then checked again as a whole.
- Messages in `messages/en.ts` and `es.ts`, catalogue entries, the docs page `docs/plan-file.md`,
  `docs/tool-server.md` if it lists the arguments, and the changelog fragment.

## Done

- `geometry/__tests__/parking.test.ts`: a ramp from a 0.30 m footway reads 9.2 % from the stated
  level and from a named spot level; the ground end follows a stated ground; the two ends on one
  floor work with a level and are refused without; an unknown point leaves the ramp out; a floor
  holding only a level is questioned and is not the ground floor, and a plan that has no such
  floor reads as before.
- `mcp/__tests__/parkingTools.test.ts`: `grid_add_ramp` with the new arguments, and its refusals.
- `ownWords`, tolerances and contract tests; typecheck, lint, build and scoreboard once each.
