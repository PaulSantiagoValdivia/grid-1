# 2026-12-01: rooms and room blocks that repeat, as types counted per floor (CMD-76)

## For people

- Grid finds the rooms, flats and units that repeat and groups them into types the same in size,
  use, openings and finishes, named the same way every time, with how many of each are on each
  floor and where each one is: ask for module types or the studios by size per floor and get one
  answer, not one made up from room names (CMD-76).

## For agents

- `grid_schedule of=types` (new value): every type of room or block (a flat, a unit placed by a
  `place` or `repeat` line of the rooms text the plan was written from) with its name, kind
  (`flat`, `unit`, `room`), count, net area each and in all, the room types a block holds, and
  each floor's count with the labels or ids of its members; `leftOut` the rooms that could not be
  drawn, `fromText` whether units were read, and `rule`. Text or CSV; `floor` keeps one floor.
  Rooms are one type when their use, finishes and kinds of opening are equal and their sides, ordered
  by length, their openings' sizes and their areas differ by no more than `repeatSame` (1 cm, a new
  tolerance), so a mirrored or turned room is its type's. Names come from the flat type, the unit or
  the use, lettered A, B… most first.
- `grid_fields`, `grid_find` and `grid_count` know a room field `repeat type` (its block's type,
  else its own). `by=type` (and `where` on `type`) means `repeat type` on a plan where no room states
  a room type; on a plan where one does it is still the room type.
- `grid_areas by=type` adds the net by type (`byType`, `byTypeRule`; a line per type in the text and
  the CSV). Without `by`, the answer is as it was.
- No new code in the record.
