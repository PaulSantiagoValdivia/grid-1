# ARE-90: garden levels, falls and outdoor steps

## Outcome

A garden on a slope can be drawn as it is built, and the drawings and checks read it:

- every site thing may state its `level`: a terrace's paving, a deck, a lawn, a path, a pool's
  edge, the foot of a fence or a tree. An area or a path with a level is flat at it, so the ground
  is cut or filled to it, as a level pad is (LVL-30); a line with a level is a breakline along it,
  and a point a spot level;
- outdoor `steps` and a sloping `path` (a ramp) join two outdoor levels: `levels`, the level at the
  first and the last point of its walking line. Grid works the steps' risers out as a stair's
  are (the number of risers that brings twice the riser plus the going nearest a stride), or takes
  the `risers` the plan states, and gives the riser, the going and a ramp's slope;
- a `retaining-wall` states the ground's level on each of its `sides`, and the ground steps down
  at it; Grid gives the height it holds back;
- a `pool` is a hollow `depth` deep under its level (else drawn `waterDrawnDepth` deep);
- the plan marks each spot level and each thing's level on the ground floor, and an open outdoor
  space on the ground with no stated offset is marked at the ground under its label, not 0.000;
- a full-height gap in a low wall (a gap from the wall's foot to its top, a garden wall or a
  retaining wall) is open to the sky above it: no head, so never "too small for a person". Its
  drop between two outdoor spaces at different levels is a step, as at any opening (LVL-7, LVL-17);
- the section draws the ground through all of it, with a sunken terrace's paving at its level, a
  pool as a hollow under its water, and names each site thing it crosses with its level.

A plan that states none of the new fields reads exactly as before.

## Design

- `packages/floorplan/src/types/floorplan.ts` (C13, widened; no new convention number):
  `SiteThingSchema` takes `level` (any thing), `levels` (`[first, last]`: steps and a path),
  `risers` (steps), `sides` (`{ left, right }`, a retaining wall's ground either side, looking
  from its first point to its second) and `depth` (a pool). Refused by name on another kind, and
  `level` with `levels` on one thing. Steps may be drawn by their walking line: two or more points
  with a `width`, else a shape as before.
- `packages/floorplan/src/geometry/siteLevels.ts` (new): what the things' levels add to the ground
  (pads, breaklines and spot levels, each with the thing it is from; a thing whose lines cross a
  stated line or another thing's is set aside and named), the outdoor steps and ramps worked out
  (`outdoorSteps`), the retaining walls' held heights and the pools as hollows.
- `geometry/groundSurface.ts`: the things' levels are controls (source `thing`) and lines of the
  triangles, so sections, elevations, 3D and the ground-floor rule read them with no change there.
- `geometry/water.ts`: `waterCrossings` takes the pools as hollows beside the ponds and lakes, so
  the section draws each as water over its bed (the site measures keep reading ponds only).
- `geometry/section.ts`: `things`, the site things the line crosses, each with its stretch and
  level, for the picture to name; the viewer's `picture/section.ts` writes them over the ground.
- `geometry/rules/graph.ts`: `shortOf` reads the wall: an opening from the wall's foot to its top
  has no head, so its height is not short.
- `geometry/drawingMarks.ts`: `spots`, the ground-floor plan's spot levels and things' levels, and
  an open outdoor space's mark at the ground; the viewer draws them as level marks.
- `packages/cli`: `grid_change_site` takes `level` on any thing, and `levels`, `risers`, `sides`
  and `depth`; `grid_measure what=site` gives the steps and ramps and the retaining walls.
- Tolerances: `retainingWallDrawn`, the thickness a retaining wall that states no width is taken
  at, in the table and `docs/tolerances.md`.
- Not here: rooms text words for the new fields (another change owns `rooms/`), steps drawn as
  treads in plan, routes along outdoor steps between rooms, and a check of a riser or a slope
  against a code's figure.

## Done

- `geometry/__tests__/siteLevels.test.ts`: a terrace's paving at -0.6 is a pad, and the ground
  under it reads -0.6; a retaining wall's sides step the ground; steps of 1.2 m over 2.4 m get
  their risers as a stair's rule gives; a stated `risers` is kept; a path between two levels
  gives its slope; crossing lines are set aside; a plan with no new field has no surface.
- `geometry/__tests__/passable.test.ts`: a 2 m gap the full height of a 1 m wall is a way through;
  the same gap with a lintel left over it is still too small.
- `geometry/__tests__/section` tests: the ground line runs at the terrace's level, a pool is a
  water crossing with its bed `depth` down, the things crossed are named.
- The schema's refusals, `grid_change_site` and `grid_measure what=site` lines in their tests.
- `npm run typecheck`, `npm run lint`, the touched folders' tests, ownWords and the contract test,
  `npm run build` and `npm run scoreboard` (no count worse).
