# LVL-37: typical floors and unit types that stay linked

## Outcome

An agent working on a tower, a hotel or a block of flats changes the typical floor, a core or a
unit type once and every copy follows, without a script and without rewriting the plan:

- A plan MAY hold `floorTypes`: a named typical floor (or a typical part of one, such as a core
  of named rooms) and the floors that are its copies. A change made by any edit tool to a part on
  one of those floors (a wall moved, a room stretched, renamed or split, a door added, a fixture
  moved, a room or a wall taken out) is made on every other floor of the type, to the part that
  stands in the same place there. A core written through every floor and linked so moves as one.
- A plan MAY hold `unitTypes`: a named unit (a studio, a hotel room, a module) and its
  placements, each a group of rooms by id on a floor, as placed (moved, or mirrored east-west or
  north-south). A change to one placement's part is made on the same part of every other
  placement, moved and mirrored as that placement is.
- Overrides: a part listed as a copy's `own` is never changed from another copy and never changes
  the others, so one floor or one placement can differ on purpose. A copy that was changed apart
  stops matching and keeps its difference; the answer says which copies a change did not reach.
- One unit can be taken out of one copied floor (or a range of floors), and that floor stops
  receiving the unit's changes.
- Every argument that names floors takes ranges in floor order: `l04-l33`, `f1,f3,l10-l12`.
- The answer of every change says how many copies it reached and which it did not.

Not in this change (rooms text belongs to another change being merged now): the rooms-text
compiler writing `floorTypes` and `unitTypes` from `copy`, `repeat floors`, `unit` and `place`
lines, and the read-back giving those lines again from them. The plan model and the tools are
built so that change can write and read them.

## Design

- Schema (`packages/floorplan/src/types/floorplan.ts`): `FloorTypeSchema` (`id`, `name`,
  `floors`, `rooms`, `own`) and `UnitTypeSchema` (`id`, `name`, `placements` each `id`, `floor`,
  `rooms`, `mirror`; `own`). Optional and never defaulted, so a plan with none reads as before.
  The header paragraph says what they mean. Its convention number is not taken here: the brief
  says a new convention is named in the report, and the number given by whoever coordinates.
- Core (`packages/floorplan/src/geometry/linked.ts`, pure): the copies of a part. For a floor
  type, parts on two floors are the same part when they stand in the same place: walls by their
  ends and thickness, openings by their wall's copy, offset and width, rooms by their boundary's
  copies, items by kind, place and turn. A wall that rises through both floors (C19) is one wall.
  For a unit type, each placement's frame is the box round its rooms' walls: a point is carried
  from one placement to another by moving it box to box and mirroring it in the box when one of
  the two is mirrored. A floor range (`floorsInRange`) is read in floor order by id or name.
- CLI (`packages/cli/src/edit/linked.ts`): `carriedPatch(plan, patch)` adds to a patch the same
  change on every copy of each part it touches, ids mapped to the copies' ids, points carried
  into the copy's frame, parts added given ids of the copy's floor. `writeChange`
  (`packages/cli/src/mcp/writeTools.ts`) calls it once, right after the edit makes its patch, so
  every edit tool follows the links with no change of its own. A change of the whole plan is not
  carried.
- Tool (`packages/cli/src/mcp/linkTools.ts`, its change `edit/linkTypes.ts`):
  `grid_link` with `action`: `floors` (name a typical floor over a floor range, optionally only
  some rooms), `unit` (name a unit type from placements given as room lists), `own` and `share`
  (keep parts as a copy's own, or share them again), `remove` (rooms or a unit placement taken
  out with the walls no other room has, on a floor range only; marked `notCarried` on the patch
  so it is not carried), `unlink` (forget a type, every part kept as it is). Registered in
  `serveTools.ts`, listed in the `write` group beside `grid_set_levels`.
- Decisions: the parts stay whole in the plan's lists and a type only links them, so every
  reader, export and check reads the plan as before and nothing expands on reading; copies are
  found by where they stand, so a copy changed apart becomes an override with no bookkeeping;
  a change is carried to every copy by default, since the person's words were "the typical
  floor"; a removal is never carried.
- Words in `packages/floorplan/src/messages/en.ts` (and the draft `es.ts`), never in code.
- The sheet's coverage (`packages/cli/src/sheet/coverage.ts`) places the two new lists.

## Done

- `packages/floorplan/src/geometry/__tests__/linked.test.ts`: copies found on floors and on
  placements, mirrored too; a changed copy is not found; ranges read by id and name.
- `packages/cli/src/mcp/__tests__/linkTools.test.ts`, the tools over plan files end to end: a
  lift shaft moved on one floor of a three-floor type moves on all three; a door widened, a
  fixture moved, a window added and a room split on one floor are on every floor, each new part
  with an id of its floor; a copy changed apart is left and named; a room kept as one floor's own
  is left, and shared again; a core of named rooms moves as one while the rest of the floor does
  not follow; a room taken out of one copied floor stays on the others; a type forgotten stops
  the carrying; a unit's door moved and a window added on one placement land mirrored on the
  other; a placement taken out leaves its type the other.
- `npm run typecheck`, `npm run lint`, `npm run build`, vitest on the folders changed plus
  `ownWords`, `tolerances` and the result contract, `npm run scoreboard` (no new figures).
