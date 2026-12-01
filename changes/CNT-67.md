# 2026-12-01: fixtures set out from the wall faces (CNT-67)

## For people

- You can ask where each fixture is to be set out from the walls, so a plumber or fitter can mark
  it on site: `grid_schedule of=setout` gives each room's fixtures with the centre line's distance
  from the nearer wall face at its side, the front's distance from the wall face behind it, the
  wall it backs onto and, for a shower or a bath, the outlet where Grid's symbol draws it (to be
  checked against the fitting's sheet). `grid draw --marks setout` and `grid_view marks setout`
  draw those dimensions on the plan, with each fixture's centre line. `grid_schedule of=fixtures`
  now gives each fixture and piece of furniture its place on the plan, its turn and the wall it
  backs onto (CNT-67).

## For agents

- `grid_schedule` takes `of=setout`: `rows` (each fixture numbered, with `id`, `kind`, `label`,
  `floor`, `room`, `at`, `turn`, `centre` as `{ wall, toward: left|right, distance }` or null,
  `front` as `{ wall, distance, gap }` or null, `backsOnto` (a wall id or null) and `outlet` as
  `{ at, fromSide, fromBack }` or null), `rooms` (`{ room, items }` in the order their first
  fixture comes), `leftOut` and `rule`. Distances are metres along the fixture's own axes from
  the first wall face a line from its middle meets; a door in a wall does not end its face. A
  fixture backs onto a wall when its back is within `setOutBacksOnto` (0.05 m) of the face.
  Furniture and points are not set out. Text or CSV.
- `grid_schedule of=fixtures`: each of `fixtures` gains `at`, `turn` and `backsOnto`, each text
  line ends with its place, turn and the wall it backs onto ("backs onto no wall" when none), and
  its CSV is now one row per item: `type, id, label, floor, room, x, y, turn, width, depth,
  height, backs onto`.
- `grid_view` `marks` and `grid draw --marks` take `setout`. In the library,
  `itemSetOut(plan, { floor, groups })` (`geometry/setOut.ts`) and `DrawingMarksAsked.setOut`,
  with `DrawingMarks.setOut` placing each fixture's centre line and dimensions.
- No new code in the record.
