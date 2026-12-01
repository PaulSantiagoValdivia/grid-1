# 2026-12-01: units inside units, and a group of rooms placed mirrored (WRT-95)

## For people

- A unit in rooms text may place and repeat other units, so a group of rooms that repeats a room
  of its own is written once: a care home's household is a hall with a row of bedrooms on each
  side, the bedroom is a unit of its own, and the household is placed four times, mirrored where it
  faces the other way. Four households of fifteen bedrooms is about twenty lines (WRT-95).

## For agents

- Rooms text: a unit's body may hold `place <unit> as <label> ...` and `repeat <unit> <n> ...`
  lines, placed in the unit's own frame among its rooms, as a floor places them, to any depth.
  Before, a unit held room, wall, door, window and opening lines only.
- Ids: an inner placement's label takes the outer label after it (`A1-2`), and so do its rooms'
  and openings' ids (`r-A1-2`, `e-A1-2`). In the unit, a line names an inner placement by the label
  written (`east of A4`) and its rooms as placed alone (`r-A4`); on the floor after the unit is
  placed, by the whole label (`north of A4-2`). The inner unit's lines name a room of the unit
  around it by its id there (`door e between r and hall`).
- A unit placed mirrored mirrors the units in it: rows run and line up the other way, an inner
  `at x,y` is mirrored in the unit's frame, and an inner `mirror` is mirrored again. A placement
  turned with `turn` turns the units in it as one. A flat type's flat holds the rooms of the units
  in it; each storey of a unit with floors may hold units too.
- Refused under `rooms/syntax`, each with what to write: a unit placed inside itself, directly or
  through another; a unit with floors inside a unit; a flat type inside a flat type; `turn` and
  `along arc` inside a unit (turn the unit around it); one line placing more than 500 units,
  counting those inside. The refusal of any other line in a unit now lists `place` and `repeat`
  among the lines a unit may hold.
- The rooms grammar (`grid://guide/rooms`, the `rooms` argument of `grid_write_rooms`) has the
  topic "units inside units".
- No new code in the record.
