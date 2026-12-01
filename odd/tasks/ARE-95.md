# ARE-95: a community of lots, with their facts and the house types on them

## Outcome

An agent can write a whole community of lots on one site in a call or two, never as rooms with
thin walls: each lot a shape with its id and its facts (its status, its type, its view, and any
fact of the person's own), and each able to hold a house: a house plan of the project named by
its file, placed by reference, turned and mirrored as the lot needs, never copied in. The site
keeps its roads, water and amenities as the site's own things (`grid_change_site`), and nothing
asks the land between lots to be filled: there is no gap rule and no wall.

`grid_find` and `grid_count` read the lots and their facts ("the sold lots", "lots with a lake
view by type"), and `grid_lots` gives every lot with its area and its house's figures (storeys,
bedrooms, net and gross areas, its footprint and the share of the lot it covers), rolled up per
lot and in totals by status and by type. The site picture draws the lots, their ids and each
house's footprint where it stands.

## Design

- Schema (`packages/floorplan/src/types/floorplan.ts`, under C13, the plot, as VEW-91's water
  is; no new convention): `site.lots`, each `id`, `points` (three or more corners in order
  round it), `label`, `status`, `type`, `view` (the person's words, kept as written, never a
  fixed list: one firm's "under offer" is another's "reserved"), `properties` (C9 facts) and
  `house`: `plan` (a plan file of the project, from the project folder, as a fit-out's `base`
  is), `at` (where the middle of the house's footprint stands; the lot's middle when left out),
  `turn` (degrees counter-clockwise) and `mirror` (flipped left to right before it is turned).
  Lot ids share one set with the site's things and water. Lots may touch and may leave land
  between them: neither is a fault.
- `packages/floorplan/src/geometry/lots.ts` (new, pure): each lot's area, edge length and
  middle, the house's placement as one transform, a house plan's footprint (the outline of its
  floors on the ground, from the existing footprint code) carried onto the lot, and how much of
  it falls outside the lot, as a figure. Two lots that overlap are said, never refused.
- `packages/cli/src/quantities/lots.ts` (new): the figures of each house plan read once
  (`planAreas`, the bedrooms, the storeys) and rolled up per lot and in totals by status and
  by type; a house plan that cannot be read is said on its lot, never fatal. The house plans are
  read through `loadPlan`, so every path stays inside the project folder.
- `packages/cli/src/mcp/lotTools.ts` (new): `grid_set_lots` writes many lots in one call
  (each lot one line of text, or a row of equal lots along a line), changes their facts and
  houses, and removes them; `grid_lots` reads them back with the roll-up. `serveTools.ts` only
  registers them.
- `packages/cli/src/quantities/query.ts`: a `lot` part kind with `status`, `lot type`, `view`,
  `label`, `area`, `house plan` and the house's figures, and the lots' facts, read by
  `grid_fields`, `grid_find` and `grid_count`.
- The site picture (`planSite` and the viewer's site drawing): each lot's outline, its id and
  status, and its house's footprint.
- Words in `packages/floorplan/src/messages/en.ts` where a sentence is new; any new tolerance
  in the tolerances table; a page section in the docs for the site and the tool server.

## Done

- Schema tests: lots read, ids shared with things and water, a house's turn and mirror kept,
  bad lots refused alone by name.
- Geometry tests: area and middle of a lot; a house turned by 90 and mirrored lands where
  expected; a footprint past the lot's edge measured.
- Tool tests: 20 lots written in one call by a row; facts and a house set on some; `grid_find`
  and `grid_count` by status, type and view; `grid_lots` rolls the house figures up per lot and
  by status; an unreadable house plan said on its lot.
- Checks: the changed folders, ownWords, tolerances and the contract test, typecheck, lint,
  build and the scoreboard (not written).
