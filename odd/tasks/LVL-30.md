# LVL-30: the ground as one surface from spot levels, breaklines and pads

## Outcome

A plan can state the shape of the ground, not only its level: spot levels (VEW-86, as before),
breaklines (a line along the ground with its level at each point: the top of a bank, its toe, a
kerb, the edge of a lake bed) and level pads (an area cut or filled flat at one level: a house
pad on a hillside, a terrace, a car park's deck on a falling street). Grid makes them one surface
of triangles that passes through every stated level, bends along every breakline and lies flat on
every pad, and everything that reads the ground reads that one surface:

- the sections and elevations draw its true profile, with a corner where a line crosses a
  breakline or a pad's edge;
- the 3D ground (the app, every still and the GLB's ground) is that surface, each planar piece
  lifted as it lies, not one tilted sheet;
- the ground-floor rule, the openings below the ground, the way out and the height read the
  ground at each wall from it, so a house on its pad is on the ground and the floor below the
  street side of a car park is under it.

An agent states them in one call (`grid_set_site breaklines=[…] pads=[…]`); a plan that states
none reads exactly as before, figure for figure.

## Design

- `packages/floorplan/src/types/floorplan.ts` (C7, widened; no new convention number):
  `site.breaklines`, each `{ points: [[x, y, level], …] (two or more), label? }`, and
  `site.pads`, each `{ points: [[x, y], …] (three or more), level, label? }`. Both optional and
  never defaulted. Refused by name: a breakline or a pad edge that crosses another (the surface
  could not take both levels where they cross: give the crossing as a point of both), a fall
  stated with either (as with spot levels: they state the ground's shape), a pad with no area.
- `packages/floorplan/src/geometry/groundSpots.ts`: the triangulated ground takes constraint
  segments beside its points. After the Delaunay triangulation, each breakline segment and pad
  edge missing from it is split at its middle (the level read along it) and the points inserted
  again, until every piece is an edge of the triangles (a conforming triangulation), within a
  limit on the points added (`groundSplitsMost`, in the tolerance table). Pad corners and the
  points added on pad edges carry the pad's level, so the triangles inside a pad are flat at it;
  a stated level inside a pad is left out of the triangles, and `offBy` and `worst` say how far
  the surface is off it. A new `facets(reach)` gives the surface as planar pieces covering the
  plane out to `reach` (the triangles, then the strips beyond each outer edge and the wedges at
  each outer corner, where the ground runs on level from the last level stated), each with its
  plane, so the 3D ground can be cut to them exactly.
- `geometry/groundSurface.ts`: the breaklines' points and the pads' corners are controls
  (sources `breakline` and `pad`), the surface is triangulated whenever spot levels, breaklines
  or pads are stated (`statesSpots` widened), and `facets` is passed through.
- `geometry/groundPlane.ts`: `sceneGround` gives `facets`, the ground's pieces cut to the
  surface's planar pieces, each with its own `tilt`, when the surface is triangulated. The
  viewer's `canvas3d/Ground3D.tsx` and `export/mesh.ts`'s `groundMesh` lift each facet by its
  own tilt; with none they draw the one tilted sheet as before.
- Sections, elevations and the ground rule already read `surface.at` and `surface.along`; with
  the breaklines and pad edges as edges of the triangles their profiles corner at them with no
  change there.
- `packages/cli`: `grid_set_site` takes `breaklines` (each `"x,y level x,y level …"`) and `pads`
  (each `"<level> x,y x,y x,y …"`), each replacing the list (`edit/site.ts`, `mcp/siteTools.ts`),
  and `remove` takes them out; the receipt says what is stated. The elevation answer's ground
  words name the levels the site states, not spot levels alone.
- Not here: rooms text lines for breaklines and pads (another change owns `rooms/`), a pad's
  batter (its banks are the triangles from its edge to the levels round it), cut and fill
  volumes, and a concave pad's inner corner (the triangles across it lie flat at the pad's
  level when no level is stated there).

## Done

- `groundSpots` tests: a breakline is an edge of the triangles and the ground along it is
  linear through its levels; a profile across it corners at it; a pad's inside reads its level;
  `facets` cover the points asked and agree with `at`. They fail before the change.
- `groundSurface` and schema tests: breaklines and pads become controls, crossing lines and a
  fall beside them are refused, a plan with none reads as before.
- A section across a bank drawn with breaklines corners at the top and the toe; the ground rule
  puts a floor on its pad on the ground; the 3D ground's facets follow the surface.
- `grid_set_site` writes and removes breaklines and pads.
- `npm run typecheck`, `npm run lint`, the floorplan, viewer and cli tests touched, the
  tolerances test, `packages/cli/src/__tests__`, and `npm run scoreboard` no worse than
  `scoreboard/current.json`.
