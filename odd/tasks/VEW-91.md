# VEW-91: water bodies on the site, drawn and measured

## Outcome

A person or agent can put a pond or lake on the site with its normal water level, the top of its
bank, a shelf under the water and the slope of its sides, and Grid draws it as water and measures
it, so no lake is drawn as a room with thin walls and no shoreline, shelf, bank area or volume is
worked out by hand:

- `grid_change_site action=add kind=water` adds one (its shoreline at normal water level through
  `points`, `level`, and when known `bank`, `bottom`, `slope`, `shelf_width`, `shelf_depth`);
  move, resize and remove work on it by id, as on the site's other things.
- `grid_measure what=site` (and the answer of every site change) gives, for each water body, its
  area at normal water level, its shoreline length, the shelf band, the area inside the top of the
  bank, and the volume below normal water level and between it and the top of the bank, in the
  plan's units with acres on a plan in feet and inches. `levels` gives the volume between any two
  levels.
- The site plan (`grid_view kind=site`, `grid draw --site`) draws it as water, its shelf edge and
  the top of its bank; a section through it draws the water and its bed; the 3D views and the GLB
  draw its water sunk into the ground.

## Design

- Plan file (`packages/floorplan/src/types/floorplan.ts`, C13, BRF-3's site): `site.water`, an
  optional list of water bodies `{ id, points, level, bank?, bottom?, slope?, shelf?: { width,
  depth }, label? }`. No new convention: an optional field of the site, described in its header
  (as VEW-88's street names). Levels are in the site's ground datum (metres from the ground floor's
  floor level). The ids are unique among the site's things and its water. Decision: a list of its
  own beside `things`, not a seventh thing kind, so rooms text (owned elsewhere) and every reader
  of `things` are unchanged; rooms text names `site.water` as a part it does not hold.
- The model (`packages/floorplan/src/geometry/water.ts`, new, pure): `points` is the shoreline at
  normal water level. Above it the bank rises at `slope` (metres across per metre up) to `bank`;
  below it the side falls at `slope` to the shelf's depth, the shelf runs `width` inward level, and
  the side falls again at `slope` to `bottom`. Without a slope the sides are upright. The outline
  at any level is the shoreline offset (outward above, inward below) by the distance across at that
  level, worked with `polygon-clipping` (edge strips and corner discs), so corners round as graded
  ground does. Figures: area, shoreline length, shelf band (the water no deeper than the shelf:
  between the shoreline and the shelf's inner edge), area inside the top of the bank, and the
  volume between two levels by integrating the area over the level (Simpson's rule on each smooth
  stretch). Its sample counts and the depth drawn when no bottom is stated go into the tolerances
  table.
- Drawing: `geometry/plot.ts`/`sitePlan.ts` give each water body's rings (shoreline, shelf edge,
  bank top) and its label with its level; the viewer's `picture/sitePlan.ts` fills it with the
  pool's water colour, the shelf edge and the bank top dashed. `geometry/siteScene.ts` adds its
  water as a block from its bottom (or the drawn depth) to its level, and `groundPlane.ts` cuts the
  ground over it. `geometry/section.ts` gives each stretch of the line through water with its level
  and the bed's profile; the viewer's section picture fills it as water.
- Writing: `packages/cli/src/edit/site.ts` (`changeSiteThing` with kind `water`) and
  `mcp/siteTools.ts` (the new arguments); refused with nothing written when the water body would not
  be read (a bank below the level, a bottom above it, a shelf deeper than the bottom). The plan is
  changed through the patch, never the loaded plan.
- Measuring: `packages/cli/src/quantities/site.ts` adds the water lines and data; `grid_measure`
  takes `levels` ("low high") for site.
- Docs: `docs/plan-file.md`, `docs/tool-server.md`, `docs/tolerances.md`; changelog fragment
  `changes/VEW-91.md`. No new message code.

## Done

- `packages/floorplan`: schema tests (accepts a water body; refuses a bank below the level, a
  bottom above it, a shelf deeper than the bottom, a shared id); `water.ts` tests against figures
  worked by hand (a square pond's area, shoreline, shelf band, bank area, volume of a frustum);
  the site plan, the 3D blocks and the section give the water; purity and tolerance tests pass.
- `packages/viewer`: the site plan's SVG fills the water and dashes the bank and shelf; the
  section fills the water.
- `packages/cli`: `grid_change_site kind=water` adds, moves, resizes and removes one;
  `grid_measure what=site` gives the figures in metres and in feet with acres, and `levels` the
  volume between two levels; tool list under its ceiling.
- Build, type check, lint, the tests of the folders touched, the scoreboard.
