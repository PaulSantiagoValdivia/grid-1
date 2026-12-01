# ARE-99: routes walked on the free floor, door to door, with the path

## Outcome

An agent asking `grid_measure what=route` with `walk "free floor"` gets the way a person or a
robot actually walks it on one floor:

- from a room's middle, a door or opening, or a point, to a room, a door or opening, a point, or
  the nearest way out;
- round the fixtures, racks and columns standing on the floor, and round a wall that stands in a
  room without dividing it (a wall across a room is a barrier, crossed only by its own doorways);
- the true shortest: the search runs over the whole floor at once, every doorway a node, so the
  nearest way out is the one with the shortest walk, not the one with the fewest rooms, and the
  other ways out are listed with their own shortest walks;
- the walked polyline, its length, each room's share and each doorway crossed, in order;
- every step on the way (a door's sill, a change of floor level between rooms), and with
  `step_limit` the doorways whose step is higher than the limit are not used and said so.

`what=graph` gives the rooms and the doorways of the plan in one call (each room with its floor,
use and middle; each door, opening and open side with the rooms it joins, its width, sill and
step, and the ways out), so an agent building its own map does not ask room by room.

`grid_view` with `route` draws the walked line on the plan picture. An option, `along_walls`,
walks a room along its walls at an offset: the loop, its length and its corners.

The existing route (`walk` left out) answers exactly as before, so no length the scoreboard or a
test holds moves.

## Design

- `packages/cli/src/quantities/freeWalk.ts` (new, its own module so the route's many-rooms and
  many-targets work combines with it at merge): one floor's free floor as zones (rooms joined by
  open sides walk as one), its barriers (room outlines, fixtures that take floor, columns, walls
  standing inside a room cut round their own openings), and the doorways as pairs of points joined
  face to face (`crossingOf` in `walked.ts`, the convention the room-to-room walk already uses).
  One A*-style search (Dijkstra, a straight-line bound) over corners and doorway points, with the
  lines of sight worked out only from the points the search takes, ends at the first target it
  reaches, so the shortest of many targets falls out of one search. The answer: polyline, length,
  legs by room (a line across an open side split where it crosses), doorways with their steps.
- `packages/cli/src/quantities/wayMap.ts` (new): `what=graph`, the rooms and doorways in one
  record, from `wayGraph` and `planSteps`.
- `packages/cli/src/quantities/wallWalk.ts` (new): a room's outline set in by an offset, clear of
  its fixtures, as a loop.
- `packages/cli/src/mcp/readTools.ts`: small edits only: the `walk`, `to_x`, `to_y`, `step_limit`
  and `along_walls` arguments and `graph` in `what`, each handing over to the modules above, and
  `route` on `grid_view` drawing the line through the plan picture's existing marks.
- Any new distance (how far a walk keeps from a corner, the offset's default) goes into the
  tolerances table. No new message code is planned; no change to `types/floorplan.ts`.
- Decisions: the free-floor walk is opt-in (`walk "free floor"`) because it changes lengths; a
  doorway is still crossed at its middle; an open side may be crossed anywhere along it; the walk
  is on one floor (a route that needs a stair is refused with the plain route named instead).

## Done

- Tests in `packages/cli/src/quantities/__tests__/freeWalk.test.ts`: a rack between two doors is
  walked round; a free-standing wall is walked round; a wall across a room with no doorway is a
  barrier; the nearer of two doors out is picked by walked length where the fewest-rooms search
  picks the far one; a polyline whose length equals the answer's; a sill over `step_limit` is
  walked round and named.
- Tests for `what=graph`, `along_walls` and `grid_view route` through the tool server.
- The ownWords, tolerances and contract tests pass; typecheck, lint, build and the scoreboard do
  not get worse, and no route length the scoreboard holds moves.
