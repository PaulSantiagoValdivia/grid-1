# LVL-36: roofs that follow the floor's outline

## Outcome

A stated roof follows the walls it stands on, whatever their shape, and is never lost without a
word. Today a roof's eaves run round the smallest rectangle of the outside walls' end points:

- a round pavilion is one whole curved wall whose two ends are one point, so its walls hold no
  rectangle, the stated roof is dropped, Grid lays its flat roof instead and the check says
  nothing;
- an oval's curved walls are framed by their end points only, so the rectangle misses the bulges
  and a sloped roof rises from the wrong lines;
- a hip over a round or many-sided floor rises from the four sides of a rectangle, not from the
  walls, so its eaves stand above most of the walls;
- a hip over an L or a T is one roof over the whole rectangle: the two sides of the inside corner
  get no slope, the roof over the missing corner is cut away and the wing's eaves float over its
  walls.

When this is done:

- the roof's eaves run along the outside walls' real lines, curves followed piece by piece, so a
  round or oval floor's roof is laid and rises from its walls;
- a hip over a floor whose outline is convex (a circle, an oval, an octagon, a rectangle) rises
  from every side of that outline at the stated pitch: a cone of facets over a round pavilion;
- a gable or a hip over an L, T, U or any outline of square corners is laid as wings, one roof per
  wing (the largest rectangles the outline holds), the higher where two wings overlap: the roof
  closes with valleys at the inside corners and every wing's eaves meet its walls; a flat or
  mono-pitch roof is one plane over the whole outline, as now;
- a stated roof that is not laid is named by the check, with why: no walls to stand it on, a
  floor above covering it all, or the ground over it.

The 3D model, the GLB and OBJ, the sections, the elevations, the headroom figures and the
take-off read the new roof, because they all read the roof's underside through `roofs.ts` and the
envelope's facets.

## Design

- `packages/floorplan/src/geometry/roofOutline.ts` (new): the eaves line of a floor's roof: the
  roof walls' centre lines, a curved wall as its chords (`wallSegments`), joined end to end into
  closed rings. Whether a ring is convex, and whether its sides all run along the roof frame's two
  axes; the largest rectangles an outline of square corners holds (`roofWings`), on the grid of its
  corners' places. Pure, and gives null where the lines do not close into one ring, so the roof
  falls back to its rectangle as before.
- `packages/floorplan/src/geometry/roofs.ts`: the frame stands on the walls' segments, not their
  end points, so curves count. `RoofShapeOverFloor` gains `wings`: each a convex piece of the plan
  and the planes over it. One wing (every roof but a gable or hip over a non-convex outline) keeps
  today's reading: the underside is the lowest plane. A hip over a convex ring takes one plane per
  side of the ring (consecutive sides in one line made one). Over an outline of square corners a
  gable or hip takes one wing per largest rectangle, each with its own gable or hip; the underside
  is the highest wing over the point. `roofHeightAt`, `roofUnderside`, `roofFacets`,
  `regionsAtLeast`, `wallTopProfile`, `undersideAlong`, the rooflights' and dormers' places read
  the wings. `planes` stays every plane, so "is it sloped" still reads it; the readers that take
  the lowest of `planes` themselves (IFC cutting, the volume under the roof, the take-off's roof
  figures) take one wing's planes where there is one, and the wing a wall or room stands in
  otherwise.
- `packages/floorplan/src/geometry/validate.ts`: new code `floor/roof-not-drawn` (warning): a
  floor states a roof and the envelope lays none of it, with why.
- No new convention and no schema change: the roof file states the same fields.

### Decisions

- Wings are the outline's largest rectangles, overlapping, with the highest over each point. For a
  hip this is the hip roof over an L, T or U with valleys at the inside corners. For a gable each
  wing's ridge runs its full length, so the wings cross where they overlap with a gable end on the
  outside walls of the corner: a cross-gabled roof. Both close, and every wall top meets the roof.
- A roof over more wings than `roofWingsMost` (in the tolerance table) keeps its rectangle and the
  check says why.
- A mono-pitch or flat roof stays one plane cut to the outline: it already follows it.

- Separate blocks of one floor (built in the second step): a stated roof is laid per block, each
  block's eaves line its own roof, as wings that do not overlap. Grid's own flat roof (no roof
  stated, no floor height) lies over each block standing apart at the tallest wall standing in it
  (`lowBlocks` in `envelope.ts`, through `tallestDrawnWall`'s new filter), where it lay on the
  tallest wall of the whole floor.

### Not built here

- Barrel and curved roofs over a band: a new roof shape in `RoofSchema`, left for its own change.
- Parts of one joined block with walls of different heights still share one flat roof at the
  tallest; only blocks standing apart are roofed on their own walls.
- A curved wall is not cut by the roof (`wallAxis` throws for it, so its top stays its height); a
  hip over a circle meets it at the eaves, so this shows only when the eaves differ from the wall.
- The take-off's roof edges (`roofEdges` in the CLI's `estimate.ts`) are still worked out over the
  rectangle, as its rule says; a cone or a roof of wings has other edges.
- The IFC cuts a wall or space under a roof of wings by the planes of the one wing standing highest
  over its middle (`planesNear`), so a gable end of a crossing wing over a wall is not cut into it.

## Done

- `packages/floorplan/src/geometry/__tests__/roofOutline.test.ts`: a round pavilion's hip is laid,
  rises from the circle (eaves on the wall, ridge at the centre) and the check is quiet; an oval's
  frame holds its bulges; a hip over an L has its eaves at the stated height on every outside
  wall, a valley at the inside corner and its top at the narrower wing's ridge; a T likewise; a
  rectangle reads exactly as before; a stated roof with nothing to stand on is named by
  `floor/roof-not-drawn`.
- The existing roof tests (`geometry/__tests__/roof*.test.ts`, `rooms/__tests__/roof*.test.ts`)
  pass unchanged.
- `npm run typecheck`, `npm run lint`, `npm run build`, the floorplan geometry and rooms tests, the
  own-words, tolerances and contract tests, and the scoreboard no worse.
