# 2026-12-01: zones marked inside one open room by an outline or a strip (CMD-75)

## For people

- The parts of one large open room, a lounge's bar, dining and window seats or an open office's
  quiet zone, can be marked as zones without drawing a wall: by their corners, or as a strip
  along one side of the room by its depth or its share of the floor. Each is measured, its seats
  and desks counted, coloured by its use and named on the drawing, while the room keeps its area
  and the totals count its floor once (CMD-75).

## For agents

- New tool `grid_mark_zone`: `room`, `name`, `use`, and `outline` (corners `"x,y"`) or `side`
  with `depth` or `share`; `zone` draws an existing zone of the room anew, `remove` takes it out
  with the dividing lines only it lists. The zone is written as a room with `partOf` and
  dividing lines `<zone>-line`, so `grid_areas`, `grid_measure what=seats`, `grid_count by="item
  zone"`, the drawing and the sheet read it as a zone. The answer carries `zone` (`id`, `room`,
  `name`, `use`, `area`, `share`, `lines`, `items`, `seats`, `desks`, `covers`; `removed` on a
  remove). An outline that crosses itself or leaves the room, a zone overlapping another zone of
  the room, a zone of a zone, a strip taking the whole room or falling in two parts, and a zone
  along a curved wall are refused, writing nothing. No new code in the record.
