# ARE-93: a door states the ground it opens onto, and the front door starts on any floor

## Outcome

A house on a hillside entered from the street on its top floor, and a stepped block entered at
both its top and its bottom, are read as they are built:

- A door may state the level of the ground it opens onto (`ontoGround`, metres in the plan's
  datum, the one a floor's `elevation` and `site.ground` use). A door out of a floor that stands
  above the site's ground is a way out when the ground it opens onto is at its floor; a door out
  of a floor at the ground that opens over lower ground is said to open in mid-air, with its own
  height. On a slope the site states, a door with no level of its own takes the ground at its
  place, as before.
- The door the plan names as its front (`front.opening`) opens onto the ground unless the door or
  the slope says otherwise, so it is a way out on whatever floor it stands. The way-out check
  starts from its floor, the routes out and the access measure leave by it, and the walk-through
  starts at it.
- An agent states both with `grid_change_opening`: `onto_ground` and `front`.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `ontoGround` on an opening, optional and never
  defaulted, documented under C7 as LVL-4's ground is (no new convention number).
- `packages/floorplan/src/geometry/ground.ts`: `GroundLevel.doorGround(floor, opening)`, the
  height of the floor over the ground a door opens onto and where it was read (`stated`, `slope`,
  `front`), or null; `GroundLevel.wayOutBy(floor, opening)`, whether a door out of the floor is a
  way out at the ground: by `doorGround` when it gives a height, else by the floor
  (`aboveGround`). A floor that states what lies below it (C23) other than the ground takes only
  a stated level, never the front door's reading.
- `packages/floorplan/src/geometry/rules/check.ts`: every floor's doors out are read by
  `wayOutBy`. A floor above the ground with a door onto the ground keeps those doors as its ways
  out, is checked from them as a ground floor is, and says its other doors out open in mid-air.
  A floor at the ground drops a door that opens over lower ground (as CNT-49 did on a slope only).
  A floor with no door of its own reads exactly as before.
- `packages/cli/src/quantities/measure.ts`: a route out leaves by a door `wayOutBy` takes.
- `packages/cli/src/quantities/access.ts` and `packages/cli/src/brief/lines.ts`: the step between
  the ground and the floor at the entrance door reads the door's own ground first.
- `packages/cli/src/describe/walk.ts`: the floor the named front door stands on is walked first.
- `packages/cli/src/mcp/readTools.ts`: the doors out of a floor above the ground leave out a door
  that opens onto the ground.
- `packages/cli/src/edit/edits.ts` and `packages/cli/src/mcp/writeTools.ts`: `grid_change_opening`
  takes `onto_ground` (a level, metres) and `front` (true names the door the plan's front door).
- Decisions: the order is the door's stated level, then the site's slope at the door, then the
  front door read at its floor; naming a front door is taken as saying it is entered from the
  ground. A rooms-text line (`onto ground 5.6`) is left to the rooms-text compiler's owner; until
  then a plan with the field reads back in Grid's own terms for that floor.
- No new message code and no new tolerance (the height limit is `outsideDoorAboveGround`).

## Done

- Floorplan tests: a top-floor street door with `ontoGround` is a way out and its floor is checked;
  the same door named the front with no level is too; a bottom door stating lower ground is said
  in mid-air; a stepped block with doors out at two levels has no door flagged.
- CLI tests: a route out from the top floor leaves by the street door; the access entrance and
  the walk start at the named front on the top floor; `grid_change_opening` writes `ontoGround`
  and `front`.
- The ownWords, tolerances and contract tests pass; typecheck, lint, build and the scoreboard
  do not get worse.
