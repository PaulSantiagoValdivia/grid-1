# WRT-93: the bearing of any wall, in words

## Outcome

Asking which way a wall faces gives its bearing in degrees in the text, for any wall. The
answer of `grid_measure what=facing` lists every outside face with its bearing, clockwise from
the north the plan states; with `wall` it answers for one wall, and for a wall with no outside
face (a dividing wall) it gives the bearing of both its faces. Before, only the front had a
figure in the text; the rest were in the data only.

## Design

- `packages/cli/src/quantities/facing.ts`: `facingAnswer(plan, room?, wall?)` adds a line per
  outside stretch (wall, metres along it, the way it faces, bearing) and, for a named wall that
  has no outside face, one line with the bearing of each of its two faces from the wall's
  direction at its middle, turned by the north used (the plan's, else the top of the drawing, as
  the answer already says first). The data gains `insideWalls`, and `walls` is cut to the wall.
- `packages/cli/src/mcp/readTools.ts`: facing takes `wall`; an unknown wall is refused.
- No new code, tolerance or convention. Nothing in the loaded plan is changed.

## Done

- A test in `packages/cli/src/mcp/__tests__/facing.test.ts` for the outside list, one outside
  wall and a dividing wall, with a tilted north.
- ownWords, tolerances, typecheck, lint, scoreboard.
