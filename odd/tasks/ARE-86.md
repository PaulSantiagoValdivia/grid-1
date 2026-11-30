# ARE-86: the free wall length of each room

## Outcome

`grid_takeoff` gives, for every room, the length of its wall face that is free of doors, windows
and openings (`freeWall`), and takes an optional `margin` (metres) off each free stretch at an
opening and at a corner. A room of 4 m by 5 m with a 10 m run of glazing no longer counts that
glazing as wall: before this, the only figure was skirting, which takes off doors and doorless
openings but not windows.

## Design

- `packages/cli/src/quantities/takeoff.ts`: `freeWallLength(room, margin)` walks the room's solid
  sides (a dividing line is no wall). On each side it takes the stretch along the wall, cuts out
  every opening on that wall (merged where they overlap), and keeps each remaining stretch less the
  margin at both ends (an end is an opening or a corner of the side), never below nothing. A curved
  wall is taken by length less its openings, less the margin at each of them and at its two ends.
  `RoomTakeoff.freeWall` carries it, `planTakeoff(survey, floors, rooms, margin)` passes the margin.
  A void has the figure of its walls, as its wall faces are still taken off.
- `packages/cli/src/mcp/readTools.ts`: `grid_takeoff` gets a `margin` argument (the existing tool is
  extended, no new tool) and the room line and the data say the free wall, with its rule in
  `TAKEOFF_RULES.freeWall`.
- No new tolerance, no new message code, no change to `types/floorplan.ts`, nothing changes a plan.
- Decision: the margin is in metres, as the plan's other lengths are, and is 0 when left out.

## Done

- A test on a room with a door and a window: the free wall is the perimeter less both, with and
  without a margin; two overlapping openings count once; a margin larger than a stretch gives 0.
- The ownWords and tolerances tests pass; typecheck, lint and the scoreboard do not get worse.
