# 2026-11-30: grid_add_room adds outdoor and roofed outdoor rooms (CMD-67)

## For people

- Adding a lanai, porch, deck or terrace now makes outdoor space, roofed or open, with open
  edges, a railing or posts. It is no longer a walled room counted in the areas inside (CMD-67).

## For agents

- `grid_add_room` and `grid edit add-room` take `outdoor` (the kind of outdoor space), `roofed`
  (`yes` or `no`), `edge` (`open`, the default, `railing` or `posts`) and `railing_height`, which
  a railing needs. Posts are written as square columns. The wall the space stands against stays
  an outside wall, and the answer says what the space and its edges are. `roofed`, `edge` and
  `railing_height` without `outdoor`, and `door_width` with it, are refused.
- A room added indoors against outdoor space now leaves the wall between them an outside wall,
  where it made it an inside one. No new code in the record.
