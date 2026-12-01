# CNT-72: garden items: a fountain, a pergola, a planter and a garden bench

## Outcome

An agent drawing a courtyard or a garden places its fountain, pergola, planters and benches as
items, never as walls, so they add nothing to the wall counts, the measures, the checks or the
exports that read walls:

- Three new kinds of item: `fountain` (a basin with its jet), `pergola` (posts, two beams along
  its length and slats across it at a set spacing) and `planter` (a box of earth with its rim).
  The existing `bench` serves as a garden bench, with a library entry of its own
  (`garden-bench`). Each is placed by `grid_place_item` or `grid_add_item` by its library name or
  kind, or by an `item` line of rooms text, as every item is.
- Each is drawn in plan by its own symbol, raised in 3D (the view, the stills, the GLB and the
  OBJ) as its own blocks (the pergola as its posts, beams and slats), and seen in the elevations
  when it stands in the open: in no room, or in outdoor space.
- Garden items stand in the open: one placed outside every room is not named as standing in no
  room (`item/outside-rooms`). A pergola stands open over the ground: what stands under it (a
  table, a bench) does not stand in it, and it blocks no doorway or route.
- Plain words are read as the kinds: `water feature` a fountain, `raised bed` a planter,
  `garden bench` and `park bench` a bench, `arbour` a pergola.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `GARDEN_KINDS` (`fountain`, `pergola`,
  `planter`) inside `ITEM_KINDS`, after the joinery; the plain words in `ITEM_KIND_WORDS`. No new
  field and no new convention: C6 and C30 hold them as they are.
- `packages/floorplan/src/geometry/gardenKinds.ts`: the three kinds' registry entries, symbols
  and solids. A fountain and a planter are fixtures (they take the floor they stand on); a pergola
  is furniture (it takes none) and `underfoot` (things stand under it, as on a rug). The
  pergola's posts are set at its corners and along its length at most a set span apart, its two
  beams run along its back and front over them, and its slats run across it at a set spacing on
  top. Its post size, its post span and its slat spacing are Grid's own drawing sizes, in the
  tolerance table (`pergolaPost`, `pergolaSpan`, `pergolaSlats`).
- `packages/floorplan/src/geometry/itemKinds.ts`: a kind may say it stands `outdoor` (in the
  open); `standsOutdoor(kind)` reads it. The garden kinds and `bench` say so. `items.ts` does not
  name an outdoor kind as standing in no room.
- `packages/floorplan/src/geometry/facade.ts`: each item of an outdoor kind that stands in no
  room or in outdoor space is seen in the elevations, each of its blocks as a face of kind `item`
  (as a column is, VEW-90), drawn over what stands behind it, never hiding a wall's face, and
  left out of the building's silhouette and of the planes the building's faces are weighted by.
  `items` lists those seen.
- Library entries in `library/builtIn.ts`: `fountain`, `pergola`, `planter`, `garden-bench`.
- Words in `messages/en.ts` and `es.ts` (each kind's noun, count and what an agent is told of
  it); `grid_add_item`'s description names the garden kinds.
- No new message code.

Not done here: a pergola's slat spacing set per item. That needs a new item field, which rooms
text would have to write back, and the rooms-text reader is another change's to edit.

## Done

- `packages/floorplan/src/geometry/__tests__/garden.test.ts`: the kinds are held and read from
  their plain words; each symbol and solid lies inside its footprint; the pergola has posts at
  its corners and along its length no more than the span apart, two beams and slats at the
  spacing; a garden item outside every room is not named, a table under a pergola does not stand
  in it; a plan with a courtyard, a fountain, a pergola, planters and benches placed by rooms text
  has the same walls as without them, and its elevation shows the items in the open and not one
  inside a room.
- `packages/cli/src/mcp/__tests__/garden.test.ts`: `grid_place_item` places each garden entry in
  a courtyard, the wall count stays as it was, and the answer names no fault.
- The kinds lists in `itemKinds.test.ts`, the library test and `fixtures.test.ts` hold the new
  kinds; the tolerance table test holds the three new sizes.
- `npm run typecheck`, `npm run lint`, `npm run build`, the tests of the folders touched, the
  own-words and contract tests, and `npm run scoreboard`.
