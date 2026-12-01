# 2026-12-01: a row of rooms by count, and a row given a new count (WRT-96)

## For people

- A row of rooms is one line of rooms text: `rooms cub 20 "Cubicle {n}" - * x 3 north of corridor
  fill corridor door to corridor 0.9 wide` writes twenty cubicles along the corridor, each as wide
  as the corridor's length allows with the walls between, each with its door. A width in place of
  `*` gives each room that width; `runs` says which way the row goes, `open to <room>` leaves each
  room open to it. The plan reads back as that line (WRT-96).
- `grid_respace_row` raises or lowers a row's count in one call and says the width each room gets,
  the row's length before and after, and what the new count breaks, writing nothing when the text
  is refused (WRT-96).

## For agents

- Rooms text: a `rooms <id> <n> "<name>" <use|-> <w> x <d> <where> [runs <side>] [fill <length> |
  fill <room>] [open to <room>] [<room words>] [door|opening to <room> <opening words>]` line
  writes rooms `<id>-1` … `<id>-<n>` and doors `<id>-<k>-door`; the row's id names the whole row on
  later lines. Each row is said in `guesses` ("row 'cub' is 20 rooms … each 2.60 m wide and 3.00 m
  deep inside, 53.90 m in all") and given in the compile result's new `roomRows` (line, row, floor,
  count, runs, rooms, width, depth, size, length, fill); a door guess said of every room of a row
  is said once for the row (`'cub-1-door' to 'cub-20-door' (20)`). A row past the room it is
  placed beside is `rooms/row-overrun`, a fill it cannot meet `rooms/fill`, both with the row's
  own words. Refusals of the line are `rooms/syntax`, `rooms/size` and `rooms/duplicate-id`.
- New tool `grid_respace_row` (after `grid_mirror`; 73 tools): `row`, `count` (1 to 500),
  `keep` (`width` | `length`), `dry_run`. Data: `written`, `dryRun`, `row`, `count`, `rows` (each
  line's `before` and `after`: count, width, depth, length, fill, rooms) and `breaks` (one
  sentence each). Refused, writing nothing, for a row the plan's rooms text does not write (naming
  the rows it does), a count that is no whole number, or a count the text is refused with (its
  sentences listed). No new code in the record.
