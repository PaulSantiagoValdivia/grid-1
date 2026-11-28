# VEW-90: columns in sections and elevations

## Outcome

A section through an open office or a car park shows its columns: a column the line cuts is
drawn cut, solid with the walls and slabs, from the floor it stands on up to the underside of
the slab or flat roof over it; a column beyond the cut is drawn seen, its faces that turn toward
the person looking. An elevation shows the columns that stand clear of the walls (a colonnade, a
porch, an open ground floor) as seen faces, and leaves out a column the walls in front of it
hide whole. Sheets draw the same sections and elevations, so they show them too.

## Design

- `packages/floorplan/src/geometry/elevations.ts`: `undersideOver(envelope, elevations)`, the
  lowest underside over a point of a floor's plan (another floor's slab, a flat roof), read the
  same way `wallTopsUnder` reads it for a wall's middle.
- `packages/floorplan/src/geometry/columns.ts`: `columnStanding(plan, column, over)`, how high a
  column stands in a drawing: from its own floor's level to its stated height over the floor it
  rises `through` (or its own), else up to the underside over it there, else that floor's storey
  height. The 3D view's `columnRise` is left as it is.
- `packages/floorplan/src/geometry/section.ts`: every column the checks keep (`soundColumns`) is
  cut once, whole, as a part of kind `column` (so it joins the cut), and its footprint's faces
  beyond the cut are `beyond` faces of kind `column`, drawn as every face is.
- `packages/floorplan/src/geometry/facade.ts`: each column a face of kind `column` (its width
  across the view, at its nearest point), with `column` naming it; a column face hidden whole by
  the faces in front of it is left out as a wall's is. `Facade.columns` lists those seen.
- The viewer draws both through its existing code: a column's face is a light seen face in an
  elevation, as a wall's set-back face is.
- Decisions: a column under a sloped roof stops at its storey height (the roof's underside along
  a point is not read here); a column rises from its storey's floor, not a raised room's.

## Done

- Tests in `packages/floorplan/src/geometry/__tests__/` and `packages/viewer/src/picture/__tests__/`:
  a line through a column cuts it slab to slab; a column beyond is seen; a column outside the walls
  is seen in elevation and one behind a solid wall is not; a column through floors is cut whole.
- `changes/VEW-90.md`; typecheck, lint, build, the touched test folders and the scoreboard.
