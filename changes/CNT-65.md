# 2026-12-01: seat rows laid out along a room's edge, with aisles (CNT-65)

## For people

- A hall, a lecture room or a lounge is filled with rows of seats in one step: the rows follow a side of the room, a straight or curved wall, or curve round a point such as a stage, with the seat size, the spacing of the rows and the aisles you give, or Grid's own figures. The seats keep clear of doors, columns and what already stands in the room, and you are told how many there are in the room, on its floor and in the plan (CNT-65).

## For agents

- New tool `grid_lay_seats` (a change of the plan, after `grid_furnish_rooms`): `room` and one edge, `front` (a side), `wall` (a wall's id, straight or curved; a curved one's rows curve round its centre) or `centre` (`"x,y"`, with `radius` the first row's front from it); `seat_width`, `seat_depth`, `row_spacing` (back to back), `aisles` (how many, evenly spaced, lined up row behind row) and `aisle`, `side_clear`, `front_clear`, `rows`, `count`, `group`, `label`. Each seat is a `seat` item, `<group>-<row>-<n>` (`<room>-seat` by default), counted one seat each; laying a group out again replaces it. It answers `seats`, `rows`, `perRow`, `blocks`, `first`, `last`, `removed`, `leftOut` (`door`, `column`, `item`) and `counts` (`room`, `floor`, `plan`), the same figures `grid_measure what=seats` gives. It refuses a call with no edge or more than one, a row spacing less than the seat's depth, and a set-out where no seat fits.
- Three new entries in the tolerance table, Grid's own figures, not a code's: `seatRowSpacing` (0.9 m), `seatAisle` (1.2 m, also the clearance from the walls) and `seatFrontClear` (2 m). Each default used is said in `guessed`.
- No new code in the record. Rooms text has no line for it yet.
