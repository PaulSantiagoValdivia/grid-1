# 2026-12-01: taped lengths and walls placed by their face in rooms text, and grid_record_taped (WRT-97)

## For people

- What was taped on site is written with the rooms: `taped kitchen north 4.215` for a side,
  `taped kitchen sw to ne 5.12` for a diagonal, any corner to any corner (`north.2/east to sw`),
  each with its own tolerance (`within 0.01`) and id if wanted. Grid sets each against the drawing
  after every run, as it already did for taped lengths in the plan file (WRT-97).
- A wall placed by the face the tape ran along says so on its wall line, `wall kitchen north face`
  or `wall between kitchen and hall face hall`: the plan file keeps that face, so a thickness
  changed later grows away from the room (WRT-97).
- `grid_record_taped` records taped lengths in a plan already written, by the same words, and takes
  them off by id or by place. The read-back writes both again as rooms text (WRT-97).

## For agents

- Rooms text: `taped <room> <side> <length> [within <m>] [id <id>]` and `taped <room> <corner> to
  <corner> <length> [within <m>] [id <id>]` add entries to the plan's `taped` (C15): a side is a
  compass word or `<side>.<k>`, counted as an opening line counts them; a corner is `ne`, `nw`,
  `se`, `sw` (the one corner where a side facing north or south meets one facing east or west) or
  two side words with a slash. A side is recorded as its first wall counter-clockwise, a corner as
  the two walls that meet there in the order written. `raw taped {...}` takes the record as it is.
  A text with taped lines replaces the file's taped lengths; one with none keeps them. Each line
  is said in `guesses`. A line that names no room, side or corner of the plan as drawn is refused
  with `rooms/taped`, naming the room's sides or corners.
- Rooms text: `face [<room>]` on `wall <room> <side>` (the room's own face) or `wall between <a>
  and <b>` (`<a>`'s unless named) writes the wall with `face` and its ends on that face; a stretch
  placed by its face places the whole wall it is part of. Refused on a dividing line (`virtual`)
  or naming a room the wall does not stand beside.
- `grid_describe as=rooms` writes `taped` lines and `face` words back (raw when the words would not
  give back the very record); a kept text a tool added taped lengths to has them added after it.
- New tool `grid_record_taped` (after `grid_set_facts`): `room` with `side`, or `from` and `to`, and
  `length` (`within`, `id`), or `lines`; `remove` by id or `#<n>`; `replace`. Its data adds
  `recorded` (each entry with its `place`) and `removed`, beside the `taped` table every change
  answers with. `grid_check`, `grid_describe` and `grid_write_rooms` name taped lengths and faces,
  and the grammar has a new topic, survey.
- No new code in the record.
