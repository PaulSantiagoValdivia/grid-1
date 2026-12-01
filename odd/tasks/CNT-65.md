# CNT-65: seat rows laid out along a room's edge, with aisles

## Outcome

An agent asked for a hall, a lecture room or a lounge full of seats lays them out in one call,
`grid_lay_seats`, by the room, the edge the rows follow and face, the seat's width and depth,
the spacing of the rows and the aisles cut across them. The rows follow a straight side of the
room (`front`), a wall of it, straight or curved (`wall`), or a circle round a point (`centre`),
so a fan of curved rows round a stage is one call as much as straight rows in a classroom. Each
seat is a plain `seat` item of the plan (`<group>-<row>-<n>`), drawn, counted and checked as
every other, and the answer says how many seats were laid out in how many rows and blocks, and
the seats in the room, on its floor and in the plan once they are in, by the same count as
`grid_measure what=seats`. Laying the same group out again replaces it, so a layout can be tried
again with another spacing. No agent has to place 1,800 seats one at a time, or write them as
JSON.

## Design

- `packages/cli/src/edit/seatRows.ts`: the change, `laySeats(survey, request)`, a patch of the
  plan's items. It works in a frame of rows: for a straight edge, rows parallel to it, each a
  row spacing further from it; for a curved one, arcs round its centre, each a row spacing
  further out. Along each row the seats are set out block by block between the aisles, centred
  in each block; on an arc the seats' angle apart is the one at which their front corners touch,
  so neighbours never stand in each other. The aisles are lines across the rows (radial lines on
  an arc), evenly spaced over the room's extent along the rows, so they line up row behind row.
  A seat is kept when its footprint, grown by the side clearance, lies inside the room (holes
  included) and clear of the floor kept in front of each door, the columns and the items already
  there (the obstacles `edit/fill.ts` reads, exported for it). Rows go on until a whole row past
  the room's far side holds none.
- The defaults are Grid's own figures in the tolerance table (`seatRowSpacing`, `seatAisle`,
  `seatFrontClear`), said in `guessed` as Grid's own, not a code's; a seat's size, unstated, is
  the built-in library's `seat` entry. Nothing comes from a building code.
- The tool `grid_lay_seats` is one more of `ITEM_TOOLS` (`mcp/itemTools.ts`), after
  `grid_furnish_rooms`, so `serveTools.ts` is not touched. Its counts come from
  `quantities/seats.ts`'s `planSeating` of the plan before, less the group it replaces, plus the
  seats laid out.
- Decided: a seat is the existing `seat` kind (one seat each in every count), not a new kind, so
  no convention in `types/floorplan.ts` changes. A rooms text line is not part of this change:
  `packages/floorplan/src/rooms` belongs to another change at the same time; the tool says so
  nowhere and the `row` line (CNT-47) stays the rooms text way to repeat seats.
- At most `SEATS_MOST` (5,000) seats a call, said when the room holds more.

## Done

- `packages/cli/src/edit/__tests__/seatRows.test.ts`: straight rows in a room counted by hand
  (seats a row, rows, blocks between aisles), the aisles lined up row behind row and as wide as
  asked, curved rows round a point whose neighbours never overlap, rows along a curved wall, a
  door's clear floor and a column left clear, a group laid again replaced, refusals (no edge, two
  edges, a spacing less than the seat's depth, a straight wall for centre), the counts per room,
  floor and plan, and Grid's checks finding no fault in the seats laid out.
- `packages/cli/src/mcp/__tests__/tools.test.ts` with the new tool in the order and its example.
- The tolerance table test, ownWords and the contract test; typecheck, lint, build, scoreboard.
