# 2026-12-01: roofs that follow the floor's outline (LVL-36)

## For people

- A stated roof follows its walls. A round pavilion's hip roof is drawn, rising from the curved
  wall to a point over the middle, where it was dropped for Grid's flat roof without a word; an
  oval's roof is framed by its curves. A hip over any convex outline rises from every side of it. A
  gable or hip over an L, a T or a U is laid as wings: a hip closes with valleys at the inside
  corners, gables cross, and every wing's eaves meet its walls. The 3D view, the GLB, OBJ and IFC
  files, sections, elevations, the headroom figures and the take-off all read it. Separate blocks
  of one floor each get their own roof: a stated one rises from each block's walls, and Grid's own
  flat roof lies on each block's own walls, where it lay on the tallest wall of the whole floor. A
  stated roof that is not drawn is named by the check, with why (LVL-36).

## For agents

- `floorRoofShape` frames a roof on its walls' traced pieces, so curved walls count, and gives
  `eavesRings` (the walls' centre lines joined into one ring per separate block, or none) and
  `wings`: empty for a roof of one piece (its underside the lowest of `planes`), else one per
  largest rectangle of an outline of square corners, or per separate block, each
  `{ frame, planes, reach }`, the highest over a point. `planes`
  holds every wing's planes. A hip over a convex outline that is no rectangle has one plane per side
  of it. `roofHeightAt`, `roofUnderside`, `undersideAlong`, `wallTopProfile`, `roofFacets` (a wing's
  facet may carry `holes`), `regionAtLeast` (now a list of pieces), the rooflights' and dormers'
  places read the wings; `planeOver` gives the plane of the underside over a point, `planesNear` the
  planes a reader taking the lowest of them cuts by, and `volumeUnderRoof` the volume under the
  roof. A roof over a rectangle reads exactly as before.
- `planEnvelope`: on a floor that states no roof and no height, the flat roof over a block standing
  apart is one more level facet at the tallest wall standing in it, when that is lower than the
  floor's clear height; `bottom` stays the floor's.
- New limit `roofWingsMost` (8): an outline holding more largest rectangles keeps one roof over its
  rectangle.
- New code `floor/roof-not-drawn` (`worth-a-look`): a floor states a roof and it is not drawn,
  because the walls it stands on hold no area, or the floor says something other than the open air
  lies above it.

## Codes

| `floor/roof-not-drawn` | {thing} has a roof that is not drawn | a roof over a floor whose walls close round some floor, with nothing over it |
