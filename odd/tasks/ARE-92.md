# ARE-92: massing as a path of its own

## Outcome

An agent working a site in massing (floors that state an outline and have no walls) can move,
turn and resize a building's outline on every one of its floors in one call, and sees the
massing in 3D as solid blocks, storey by storey, with the camera framing every outline:

- `grid_shape_outline` takes buildings or floors by id (every massing floor when none is given)
  and moves their outlines by `dx`/`dy`, turns them by `turn` degrees and resizes them by `scale`
  or to a `width` and `depth`, all about one centre (the middle of the box round every outline
  named), so the floors of a block stay stacked on each other. A floor with walls on it is
  refused by name: its outline follows its walls, and `grid_move` moves those.
- In the 3D view and in every still, a massing floor is a solid block from its floor to its
  ceiling (its clear height), drawn over the slab it stands on, instead of a bare plate.
- The 3D camera frames the floors' outlines as well as the walls: a plan of massing alone, which
  has no walls, no longer frames nothing, and an outline wider than the walls is not cut off.

## Design

- `packages/floorplan/src/geometry/massing.ts`:
  - `massingBlock(plan)`: for a floor slice (or a one-floor plan) that is massing, a `SceneSolid`
    of its outline from 0 to its clear height (`floorElevations` of the whole plan); else null.
  - `framedBounds(plan)`: `planBounds` (the walls) joined with every stated floor outline. Kept
    apart from `planBounds`, which the ground and `grid write` also read and which other work is
    changing now; only the 3D framing reads the new one.
- `packages/floorplan/src/geometry/scene3d.ts`: `Scene3D.massing?: SceneSolid`, from
  `massingBlock`, or given through `SceneOptions.massing` as the shell is.
- `packages/viewer/src/canvas3d/building.ts`: `buildingFrame` frames `framedBounds`; the scene
  memo keys on the block too. `Storey3D.tsx` draws the block with the shell's own extrusion
  (`shellGeometries`) in the outside wall colour.
- `packages/cli/src/edit/outline.ts`: `shapeOutlines(survey, request)`, the patch that rewrites
  the named floors' `outline` (patch `parts` on `floors`). Order: resize, then turn, then move,
  each about the one centre. `packages/cli/src/mcp/outlineTool.ts`: the tool; registered next to
  `grid_move` in `serveTools.ts` (registration only) and in the tool groups.
- No new tolerance (a nought offset is `noLength`, as `grid_move` reads it), no new message code,
  no change to `types/floorplan.ts`.
- Not in this change (other work owns those files now): a `storeys` word and outline floors in
  rooms text (`rooms/`), the elevation's level labels (`facade.ts`), roofs and the envelope.

## Done

- Tests: `massingBlock` gives a block of the outline and the clear height for a massing floor and
  none for a floor with walls; `framedBounds` covers an outline wider than the walls and a plan
  with no walls; `buildingFrame` on a plan of massing alone frames the outlines; the edit moves,
  turns and resizes every floor of a building about one centre, refuses a floor with walls, an
  unknown id and a call that changes nothing; the tool is listed in its place.
- The ownWords, tolerances and contract tests pass; typecheck, lint, build and the scoreboard do
  not get worse.
