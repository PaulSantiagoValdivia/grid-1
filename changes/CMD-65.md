# 2026-11-29: buildings, flats or rooms moved by an offset or to a line (CMD-65)

## For people

- `grid edit move` and the tool `grid_move` move buildings, flats or rooms where they stand, by a
  distance east and north or with a side of their walls on a line, with every door, window, item,
  column, stair and note that goes with them. Ids stay as they are and nothing else in the plan
  moves, so twelve villas taken back behind a set-back are one change instead of every room
  retyped (CMD-65).

## For agents

- New tool `grid_move` (after `grid_place_building`; 72 tools): `ids` (buildings, flats or
  rooms), and per axis one of `dx`/`west`/`east` and one of `dy`/`south`/`north` (a side puts the
  moved walls' outside faces on that line). A building moves everything on its floors, its floors'
  outlines included; a flat or a room moves the walls of its outline and holes, and the items,
  columns, bays, notes, sketch lines, context shapes and stairs standing wholly in it or its walls.
  Openings keep their place along their wall. Refused by name: an id that is no building, flat or
  room, a wall shared with a room left in place, a stair or ramp to a building left in place, and
  a move of nothing. Answered like every change, with `moved` ([dx, dy] in metres), `buildings`,
  `flats` and `rooms` in its data. `grid edit move` is the same, `--ids` split at commas. No new
  code in the record.
