# VEW-94: the outer dimension chain adds up to the overall, one line at a time

## Outcome

On a plan drawing, each side's walls chain is read from one line of the building: the walls that
stand on that side's outermost face. Its figures follow one set of ordinates and add up to the
overall size, with no sliver from a wall further in. The walls of a room set back from that face
(a jog, such as a bath standing behind a narrower entrance) are no longer mixed into it: they make
a second walls chain of their own on that side, drawn outside the first and inside the overall
size, between the same two ends, so it adds up too and the room behind the jog keeps its figures.

A small flat drawn today shows the mix: an entrance 1.2 wide with a bath further in to its east
writes `180 900 50 130 120 180 1220 180` under `2960` on its south side, the faces of two lines
interleaved, and the drawing leaves the numbers of the slivers out, so the figures a person reads
sum to 2660. After the change the south side reads `180 1200 180 1400` from the entrance's line
and a second chain for the bath's line.

## Design

- `packages/floorplan/src/geometry/dimensions.ts`, `mainDimensions`: a side's facade walls are split
  into lines by how far out they stand, as `groupDimensions` already does for an angled facade
  (walls within a wall's thickness of each other stand on one line). The openings chain and the
  first walls chain read the outermost line only. The other lines' wall marks and opening edges
  make one second chain.
- The second chain keeps the kind `wall`: nothing that draws or exports a dimension reads its kind
  but for rooms and radii, so no new kind is needed and no reader changes. Its ids are
  `wall-<side>-jog-<n>`, beside the first chain's `wall-<side>-<n>`, so a reader can tell the two
  apart. A second chain that says no more than the first (two blocks side by side, as deep) is
  left out, so a plan without a true jog draws as before.
- `wallMarks`: a mark that falls inside the faces of a thick wall meeting the facade (a thin
  wall's centre line, or the facade wall's own end cut at the corner) is dropped, so the corner of a jog is one figure, not a
  50 and a 130.
- Angled facades and wings (`groupDimensions`) are unchanged. No tolerance is added: the line rule
  is the wall's own thickness, as before.
- The loaded plan is never changed: dimensions are derived from the drawing only.

## Done

- `dimensions.test.ts`, "a side with a jog": an invented L-shaped plan whose second room stands
  back from the south face has a south walls chain from its outermost line alone
  (`0.2 3.8 0.2 2.0`), a second walls chain for the room set back, both adding up to the overall
  width, and no second chain on a side without a jog. It fails before the change.
- The chains-add-up helper groups a side's chains by their ids, so the lab-plan sweep checks the
  second chain as well; the sweep still passes.
- Typecheck, lint, the floorplan geometry tests and the viewer picture and canvas tests,
  `ownWords`, `tolerances` and the scoreboard (not written).
