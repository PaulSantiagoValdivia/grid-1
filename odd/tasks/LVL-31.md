# LVL-31: a roof over part of a floor

## Outcome

A floor's roof can say what it covers. Today a stated roof stands on the whole floor: its eaves
run round the rectangle of every outside wall of the floor, and every wall and room of the floor
is cut to it. So a mono-pitch roof meant for a 4 m single-storey extension at the back of a
two-storey house spans the whole ground floor, rises across its full depth, and its slope shows
through under the first floor, where the walls and ceilings of the ground floor are cut or raised
to it.

When this is done, `floors[].roof.over` says where the roof stands:

- `"open"`: only over the part of the floor with nothing above it (no floor of a higher level
  over it);
- `{ "rooms": ["kitchen", "utility"] }`: over those rooms of the floor;
- `{ "outline": [[x, y], ...] }`: over that outline on the plan.

The roof's eaves then run round the smallest rectangle of that part (the walls standing in it, the
rooms' own walls, or the outline's edges), so its pitch, ridge and slope are those of the
extension, not of the house. Only the walls and rooms under it are cut to it; the rest of the floor
keeps its own heights, and where the rest of the floor has nothing above it either, Grid lays its
flat roof there, as it does for a floor that states no roof. The 3D model, the GLB and OBJ files,
the IFC, sections, elevations, the headroom figures and the take-off read it, because they all
read the roof's planes, its envelope and the walls' tops from the same place. An agent can set it
with `grid_set` (`roofOver`), and the check names a room `over` lists that is not on the floor, or
a roof that covers no part of its floor.

A roof that states no `over` reads exactly as before.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `RoofSchema` widens with an optional `over`
  (`RoofOverSchema`): the word `open`, or an object with exactly one of `rooms` (room ids) or
  `outline` (three or more points, a ring). No new convention: it is one more optional field of the
  LVL-6 roof, as LVL-20's dormers and LVL-29's overhang were. `withFloorHeights` (a wall that
  states no height rises to the roof's top): with `over` stated, only a wall whose two ends lie in
  the rectangle of the rooms' walls or of the outline takes the roof's top; with `open`, which
  needs the floors' outlines worked out, none does (each takes its floor's height, and a wall
  stated exterior still rises to the roof, `risesToRoof`).
- `packages/floorplan/src/types/roofFrame.ts`: unchanged; it still frames a list of lines.
- New `packages/floorplan/src/geometry/roofCover.ts`: what a roof covers on plan and the lines
  its frame stands on: `open` is the floor's outline less the outlines of the floors of a higher
  level (by `level`, not by elevation, because the elevations read the walls' tops, which read the
  roof); its frame stands on the floor's roof walls (outside walls, else every solid wall) whose
  middle lies in it, else on its own edges. `rooms` is the rooms' shapes and their solid walls; its
  frame stands on the rooms' boundary walls. `outline` is the outline and the solid walls whose
  middle lies on or in it; its frame stands on the outline's edges.
- `packages/floorplan/src/geometry/roofs.ts`: `RoofShapeOverFloor` gains `cover` (null when the
  roof states no `over`: the whole floor) and `left` (rooms `over` lists that are not on the floor).
  A wall is under the roof when its two ends lie in the roof's rectangle and its middle in what it
  covers; a rooflight or dormer must lie in what it covers too. `roofOverRoom` says whether a room
  is under it: the greater part of its floor lies in what it covers. `roomHeadroom` reads it, so a
  room under the floor above keeps its storey's height.
- `packages/floorplan/src/geometry/envelope.ts`: the stated roof is laid over its cover only; the
  rest of the part with nothing above gets Grid's flat roof at the floor's clear height, as one
  more level facet of the same roof. The overhang grows the covered part only.
- The other readers of a roof over rooms (`section.ts`, `interior.ts`, `export/ifc.ts`,
  `facade.ts`, the CLI's measures) go through `roofOverRoom` where they set a room under the roof.
- `packages/floorplan/src/geometry/validate.ts`: new code `floor/roof-over-misplaced`
  (warning): a room in `over` not on the floor, or a roof that covers none of its floor. Its
  wording in `messages/en.ts` and `es.ts`, its catalogue entry, its row in the fragment.
- `packages/cli/src/mcp/setTool.ts`: `grid_set` takes `roofOver`: `open`, `rooms <id> ...`,
  `outline x,y x,y x,y`, or `whole` to take `over` off; set on the roof given in words or on each
  named floor's roof. Changing a roof's words keeps its `over`, as it keeps its rooflights.
- Rooms text (`packages/floorplan/src/rooms/`): its roof line does not write `over` yet. Its
  read-back keeps a roof that states it on a `raw floor` line (`roofHasLines` is false for it, as
  for a roof with dormers), so writing the text again keeps it.
- Docs: `docs/plan-file.md` (sloped roofs), `docs/tool-server.md` if it lists grid_set's
  arguments. Fragment `changes/LVL-31.md`.

## Done

- `roofCover` tests: the three forms over a two-storey house with a single-storey extension;
  the frame of each is the extension's rectangle.
- A plan of that house with a mono-pitch roof `over: "open"`: the roof's pitch and run are the
  extension's; the walls of the ground floor under the first floor keep their height
  (`wallTopProfile` null); the extension's walls are cut; the envelope's roof covers only the
  extension; the headroom of a room under the first floor is its storey height. The same plan
  without `over` gives the old answers (the test that would fail before).
- `rooms` and `outline` forms, the flat roof over the rest, the schema's refusals (both forms
  given, an empty list, a bad ring), the new check code, and `grid_set roofOver`.
- `npm run typecheck`, `npm run lint`, vitest on `packages/floorplan`, `packages/cli/src/__tests__`,
  the touched CLI folders, the tolerances test, the contract test, and `npm run scoreboard`.
