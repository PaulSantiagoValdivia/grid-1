# 2026-12-01: a table and its chairs, a counter and its stools, one seating set (CNT-71)

## For people

- A chair or a stool drawn at a table, a desk or a counter now belongs to it, and the check reads
  them as one placement (CNT-71). Bar stools are no longer named as standing in their bar's clear
  floor, nor a work booth's chair in its desk's, and a chair tucked under its own table no longer
  "stands in" it. The clear floor the table, desk or counter keeps now starts at the outer edge of
  its seats on that side, so a wall or another piece in that outer floor is still named. A seat in
  another table's or another piece's clear floor, and two chairs in each other, are named as before.

## For agents

- `grid_check`: a seat (`chair`, `stool`) belongs to the nearest `table`, `desk` or `counter` on
  its floor whose footprint is within 0.5 m of its own (the new tolerance `seatAtTable`, the same
  reach that makes a seat a cover), whichever way it is turned. `item/clearance-blocked` no longer
  names a set's own members in each other's clear floor, and `item/overlap` no longer names a seat
  standing in its own host. A host with seats (a counter's own `stools` included) keeps each side's
  clear floor from the outer edge of the seats standing in it there: the same wording and code, a
  zone further out. So a counter with `stools` or seats in front of it may now be named for a wall
  or an item in that outer floor that its own floor did not reach.
- `grid_measure what=seats`: the plan's answer has `sets` (each `{ host, seats }`, by id, the
  hosts in the plan's order) and a line "Seating sets: n, …" when there are any.
- The library exports `seatingSets`, `setClearanceZones`, `sameSeatingSet` and `footprintGap`
  from `@ongrid/floorplan/geometry`.
- No new code in the record.
