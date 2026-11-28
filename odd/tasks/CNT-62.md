# CNT-62: straight and curved counters and joinery

## Outcome

An agent fitting out a café, a bar, a shop or a lounge can place its counters and built-in
joinery as items, through the item tools it already uses:

- Three new kinds, all fixtures: `counter` (a counter or a bar: a top on a solid base, with
  stools along its front), `bench` (a built-in bench seat) and `joinery` (any other built-in
  unit, drawn as a box and called by its label). Each is given a length (its `width`), a depth
  and a height, as every item is.
- A counter, a bench or any other item may be curved: `curve`, the radius in metres of its
  middle line, with `centre` saying whether the curve's centre lies in front of it or behind
  it. Its width is then its length along that middle line. It is drawn, raised in 3D, exported
  and checked as the curved shape it is, never as a wall, so a curved bar no longer faults the
  room it stands in.
- A counter may state `stools`, how many stools stand along its front. They are drawn in front
  of it, evenly along its length, and counted as seats (`grid_measure what=seats`, `grid_count`).
- An item may state `pass`, the id of the opening it stands in: a serving pass, a hatch or a
  bar's opening between two rooms. That opening is then read as a pass, not a doorway: the item
  standing in it does not block it (`item/blocks-doorway`, `item/blocks-window`), it is not
  named as hanging out of its room or standing in no room, and the routes read no way through
  that opening and name no blocked door there. An item that names an opening it does not stand
  in, or one the plan does not have, is named (`item/pass-astray`).
- A curve that cannot be drawn (a radius no more than half the item's depth, or a length that
  runs past a whole turn) is refused for that item (`item/bad-curve`), as a size Grid cannot
  draw is, and the rest of the plan reads on.

## Design

- `packages/floorplan/src/types/floorplan.ts`: the three kinds in a new `JOINERY_KINDS` list
  inside `ITEM_KINDS`; three optional fields on `ItemSchema` (`curve`, `stools`, `pass`), never
  defaulted, so a plan that states none reads exactly as before. C6's header says so; no new
  convention.
- `packages/floorplan/src/geometry/items.ts`: the pen a symbol is drawn with bends for a curved
  item, so every kind's symbol, solid and footprint follow the curve with no change to the
  kinds: `u` runs along the arc, `v` across it, and a box's long sides are traced in pieces at
  fixed turns. `itemFootprint` is then the curved outline (not convex), and `itemPieces` gives
  it as convex pieces for the checks that need convex shapes (into a wall, overlap, clear
  floor). Stools are drawn as circles in front of the counter by the counter's own symbol.
- `packages/floorplan/src/geometry/joineryKinds.ts`: the three kinds' registry entries.
- The pass: `itemUseIssues` (`use.ts`) skips the opening an item names for that item, and
  `floorGraph` (`rules/graph.ts`) reads an opening some item names as a pass and leaves it out
  of every list. `itemIssues` names `item/pass-astray` and skips `outside-rooms` and
  `leaves-room` for an item that stands in its pass.
- Sizes: the stools' size and spacing and the turn a curve is traced at go into the tolerance
  table (`tolerances.ts`, `docs/tolerances.md`).
- The words in `messages/en.ts` and `es.ts`; the two codes in the rules catalogue and in the
  fragment's code table.
- `packages/cli/src/quantities/seats.ts`: a counter's stools are seats.
- `packages/cli/src/mcp/itemTools.ts` and `edit/items.ts`: `grid_add_item` takes `curve`,
  `curve_centre`, `stools` and `pass`. Rooms text is not changed here.
- Decisions: a curved item's `at` is the middle of its middle line, halfway along, where its
  frame is; stools take no floor of their own, as furniture does not; a pass is stated, never
  guessed from a counter standing in an opening, so a counter put across a doorway by mistake
  is still named as blocking it.

## Done

- Tests in `packages/floorplan/src/geometry/__tests__/joinery.test.ts`: the kinds are held,
  a curved counter's footprint follows its arc and keeps its length, its stools are drawn, a bad
  curve is refused, a counter named as standing in its pass blocks neither the pass nor the
  routes, and one that names a pass it does not stand in is named.
- A seats test for stools and a tool test for the new arguments.
- `npm run build`, `npm run typecheck`, `npm run lint`, the floorplan, viewer picture and cli
  test folders, `npm run scoreboard` no worse.
