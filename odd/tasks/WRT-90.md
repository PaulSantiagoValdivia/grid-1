# WRT-90: more kinds of site thing, measured, named and checked for where they stand

## Outcome

An agent drawing the ground round a building writes it as the site's own things, never as rooms
behind thin walls, and Grid measures and checks them:

- The site's things have more kinds: `parking` (an area, with the `bays` it holds counted),
  `bike-store`, `lawn`, `courtyard`, `planting` (a bed), `deck`, `steps`, `pergola`, `pond` (areas);
  `road` and `street` (a middle line and a width, as a path); `hedge`, `kerb`, `edging` and
  `retaining-wall` (lines); `light` (a lighting point) and `assembly-point` (points). A kind Grid
  does not know is kept as `other`, its word kept as its label, rather than the thing being
  dropped from the drawing.
- Rooms text writes them with `site <kind> ...` and takes the garden's everyday words for them:
  `garden` and `grass` for a lawn, `patio`, `drive` and `driveway` for paving, `bed` for planting,
  `car-park` for parking, `jetty` for a deck, `lamp` for a light; `fence`, `hedge`, `garden` and
  `lawn` lines need no `site` in front.
- `grid_measure what=site` gives an estimate of the external works from them: fences and gates in
  metres, hedges, kerbs and edging in metres, paving, paths, roads and the other hard surfaces in
  square metres, lawn and planting in square metres, the parking bays counted, and the soft
  remainder of the plot: the plot less the building and the hard surfaces. Each thing's own
  length or area is in the data.
- `grid check` notes a thing standing under the building (a tree's trunk or a pool inside the
  enclosed building), a thing reaching past the plot's boundary, and a tree whose canopy reaches
  over the building.
- `grid_find` and `grid_count` ask of the site's things (`part=site`, by kind, label, length,
  area), `grid_measure what=between` measures to and from one by its id, and a view's crop frames
  one by its id.

## Design

- `packages/floorplan/src/types/floorplan.ts`: the kinds added to C13's `SITE_THING_KINDS` (an
  extension of BRF-3's convention, not a new one) and one optional field, `bays`. Each kind's
  shape (line, strip, area or point) is checked by the schema from one table. An unknown kind is
  read as `other` with its word as its label, in the schema's preprocessing, so an old reader's
  fault no longer drops it.
- `packages/floorplan/src/geometry/plot.ts`: the shape table (`SITE_THING_SHAPES`) and the words
  per kind; `siteThing` draws each kind from its shape.
- `packages/floorplan/src/geometry/siteThings.ts` (new): each thing's length and area, the
  estimate groups, the soft remainder and the three placement notes, from the footprint
  `siteMeasures` already works out. Pure.
- `packages/floorplan/src/rooms/site.ts` and `compile.ts` (the dispatch only): the new kinds, the
  everyday words and the bare `fence` / `hedge` / `garden` / `lawn` lines; `bays <n>`.
- `packages/cli/src/quantities/site.ts`: the estimate lines and data in the site answer.
- `packages/rules/src/result/inspect.ts`, `catalogue.ts`: codes `plan/site-thing-under-building`,
  `plan/site-thing-past-boundary` and `plan/site-canopy-over-building` (beside the site's other
  `plan/` codes), worth a look, from two new tolerances (`siteThingUnder`, `siteThingPast`); the
  drawn-only line says the things are measured now.
- `packages/cli/src/quantities/query.ts` (part kind `site`), `quantities/measure.ts` and
  `mcp/toolkit.ts` (`what=between`), `draw/partBoxes.ts` (a crop): the things as parts.
- The drawing's order (viewer), the DXF layers, the 3D blocks and the comparison's words get an
  entry per new kind, so every reader keeps working.
- Words in `messages/en.ts` and `es.ts`; docs in `docs/plan-file.md`, `docs/rooms-first.md` and
  `docs/result-contract.md`'s code rows via the fragment.
- Decisions: a soft remainder never goes below zero; a thing of kind `other` is not counted as
  hard or soft; bays are as stated, never worked out from the area.

## Done

- `packages/cli/src/mcp/__tests__/siteThingParts.test.ts`: find, count, between and crop.
- `packages/floorplan/src/rooms/__tests__/siteKinds.test.ts`: each new kind and everyday word
  written, read back and written again; an unknown kind kept as other.
- `packages/floorplan/src/geometry/__tests__/siteThings.test.ts`: lengths, areas, estimate groups,
  the soft remainder, and the three notes (a trunk inside a room, a pool past the boundary, a
  canopy over the building).
- `packages/cli` tests for the site answer's estimate lines and the find/count/between/crop of a
  thing; `rules` contract test with the new codes.
- Checks: typecheck, lint, build, the touched folders' tests, scoreboard unchanged.
