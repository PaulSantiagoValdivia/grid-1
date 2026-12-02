# VEW-98: a stair marked UP and DN with its risers, and its opening drawn upstairs

## Outcome

- On the floor a stated stair rises from, the plan writes UP and the stair's riser count by its
  foot ("UP 14"). On the floor it arrives on, it writes DN and the same count by its arrival end.
  A stair drawn on both floors therefore reads as one stair going up from one and down from the
  other.
- The floor above also draws the edge of the opening the stair leaves in its slab, and the
  guard along it: the edge of the flights and landings joined, with the arrival edge left open
  (where people step off) and every other side marked as a guard.
- Nothing changes in a plan that states no stair, and no existing line of the stair symbol moves.

## Design

- `packages/floorplan/src/geometry/stairMarks.ts` (pure): `stairMarks(stair, end)` gives the word
  (`up` or `down`), the riser count, the point the word is written at, and, for the upper end,
  the opening's rings (the flights and landings joined, as the slab opening of `envelope.ts` is
  cut) and the guard runs: the opening's edges except those along the arrival riser.
- `PlanStair` gets `marks` (one line in `planStair`, `floorplan.ts`), next to `symbol`. The symbol
  stays as it is, so the unmerged work on other kinds of stair only has to say what `marks` need.
- `packages/viewer/src/picture/stairMarks.ts` draws the marks: the guard as a railing line (the
  look's `edge` pen), the word as text in the dimensions' colour. `scene.ts` calls it once inside
  the stair's group.
- The word is a drawing mark, written "UP"/"DN" in every language, like the bay kind marks.
- No new tolerance number: the label's offset and the arrival match are shares of the stair's own
  width and going, as the break line's are.

## Done

- `geometry/__tests__/stairMarks.test.ts`: word per end, risers, opening and guard for a straight
  and a turning stair, arrival edge left open, plan with no stair.
- `picture/__tests__/stairMarks.test.ts`: the SVG carries UP on the lower floor, DN, the opening
  and the guard on the upper floor.
- Existing stair tests stay green; typecheck, lint, build, tolerances and own-words tests.
