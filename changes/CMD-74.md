# 2026-12-01: a room's field or fact read through a door, and its difference across it (CMD-74)

## For people

- A pressure cascade, or any figure that matters between two rooms, is read door by door without
  joining the rooms by hand: ask for each door the room it opens from, the room it opens into, the
  value on each side and the difference into less from, and find or count the doors by it ("the
  doors where the pressure steps up by less than 10"). The door schedule gives the same, door by
  door with its direction, in its text and its CSV (CMD-74). A door whose swing the plan does not
  state has no direction, and Grid does not guess one.

## For agents

- `grid_fields`, `grid_find` and `grid_count` know two new door fields, `from room` and
  `into room` (the room's id, `outside` where none is, null on a door with no swing, a window or a
  doorless opening), and read any room field or fact through a door as `from.<name>`,
  `into.<name>` and `across.<name>` (into less from, a number; a fact of text such as `"15 Pa"` is
  read as its number when both sides give the same unit). They take conditions, `by` and `sum`
  as any field. A field no room has, a field of coordinates, a second reading through a door or
  `across.` of text Grid works out is refused, saying why.
- `grid_schedule` takes `across` (a room field or fact) with `of=openings` or `of=doors`, refused
  with any other `of`. Each door's row, or each door of a type, gains `across`: `field`, `from` and
  `into` (each `{ room, value }`, null for a door with no swing), `difference` and `unit`; every
  other opening's row gains `across: null`. The text adds `"pressure": from "Gowning" 15 into
  "Fill room" 30, a difference of +15` to each door's line (`of=openings`) or lists each door's
  under a heading (`of=doors`); the CSV of `of=openings` adds `opens from`, `<name> from`,
  `opens into`, `<name> into` and `<name> difference`.
- No new code in the record.
