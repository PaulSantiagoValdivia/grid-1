# LVL-38: a door on each floor of a wall that rises through floors

## Outcome

A wall that rises through floors (`through`, C19) is one wall on every floor it stands on: a lift
or stair core written once can stand from the ground floor to the roof. Today it can only hold
openings measured from its own floor. An agent that wants a door into the core on every floor has
to work out each floor's level above the wall's foot and add it to each door's sill by hand, and an
opening pattern whose `floors` list the floors above puts each copy back on the same wall at the
same height as the first, so every copy is refused as overlapping. The way out agents took was to
split the core into one wall per floor, which loses the one-wall core.

When this is done:

- An opening may state `floor`, one of the floors its wall stands on. Its `sill` is then measured
  from that floor's level, as a door of that floor would be, so "a door on floor 7 of the core" is
  `floor: "f7", sill: 0`. It follows the floor when the floors' levels change. An opening that
  states no `floor`, or its wall's own floor, reads exactly as before.
- An opening pattern on a wall through floors places its copies on each floor of `floors` that the
  wall stands on, on the same wall, each at that floor's level; floors above the wall still go onto
  the wall in the same line, as before. Copies on different floors of one wall no longer refuse
  each other; copies that truly share a stretch of the wall at the same height still do.
- `grid_add_opening` given a room on a floor above its wall's own puts the opening on that room's
  floor: the opening names it, its free stretches are those of that floor, and its height is held
  to that floor's part of the wall.
- An opening whose `floor` its wall does not stand on is read from the wall's own floor, and the
  check says so (`opening/floor-not-on-wall`), with the floors the wall does stand on.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `OpeningFieldsSchema` gains an optional `floor`
  (an id). No new convention: it is one more optional field read under C19, whose paragraph says
  what it means. Optional and never defaulted.
- New `packages/floorplan/src/geometry/openingFloors.ts`: `floorRise` (how far above its wall's
  foot a floor's stretch of the wall starts, from `wallStretches`, or null when the wall does not
  stand on it), `hasOpeningFloors`, and `withOpeningFloors`, which reads every opening that names a
  floor into a plain opening (its sill from the wall's own floor, `floor` taken off) and says which
  it could not. Taking `floor` off makes the reading safe to run twice.
- `packages/floorplan/src/geometry/patterns.ts`: `expandPatterns`, the one place every reader
  passes, reads the openings' floors first, so everything after it (the slices, the 3D, the
  exports, the checks) reads plain openings as today. A pattern on a wall through floors places
  its copies for the floors the wall stands on on that wall, raised by `floorRise`. Its overlap
  check, like the drawing check's (LVL-5), compares heights too on a wall through floors.
  `withPatterns` and the readers that skipped the expansion for a plan with no patterns
  (`validatePlan`, the CLI's plan reading, the split edit) now also expand a plan whose openings
  name floors.
- `packages/cli/src/edit/addOpening.ts` and `freeStretches` in `edit/edits.ts`: the room's floor
  is the opening's floor on a wall through floors; the free stretches count only the openings at
  that height.
- New code `opening/floor-not-on-wall` (worth a look), with its catalogue entry, its words in
  `en.ts` and `es.ts`, and its row in the change's fragment.

Decided without asking: an opening's floor is resolved when the plan is read, not written as a
raised sill, so that a change of floor-to-floor carries the door with its floor. A pattern's copies
on a wall through floors are not given `floor` (they are made fresh at every reading, already at
their height).

## Done

- `geometry/__tests__/openingFloors.test.ts`: a core through four floors with a door named on each
  floor reads with each door at that floor's level, each floor's slice holds its own door at sill 0,
  the drawing check finds no overlap, a changed floor level moves the door, and a floor the wall
  does not stand on is said with the floors it does.
- `geometry/__tests__/patterns.test.ts`: a pattern on a core through floors places one door per
  floor, each at its floor's level, with none refused; a pattern whose copies truly overlap is
  still refused.
- `cli/src/edit/__tests__`: `grid_add_opening` on a room above the wall's own floor names the
  floor and is not refused by the door on the floor below.
- `npm run typecheck`, `npm run lint`, `npm run build`, the changed folders' tests, the words,
  tolerances and contract tests, and the scoreboard no worse than `scoreboard/current.json`.
