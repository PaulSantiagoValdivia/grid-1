# 2026-12-01: routes walked on the free floor, door to door, with the path (ARE-99)

## For people

- A route can now be walked on the floor that is actually free: round racks, counters, columns
  and walls standing in a room, from or to any door, opening or point, by the shortest line, with
  the line itself, every doorway and every step on it. The nearest way out is the nearest by that
  walk. A step limit leaves out doorways a robot cannot climb. A room can be walked along its
  walls at an offset, the rooms and doors of a plan come as one map, and a plan picture can draw
  a route (ARE-99).

## For agents

- `grid_measure what=route` takes `walk` (`rooms`, the default and unchanged, or `free floor`).
  With `free floor`: `from`/`room` may be a room, door or opening, or `x`, `y`; `to` a room, door,
  opening or `outside`, or the new `to_x`, `to_y`; `width` is the body (half kept clear of what
  is in the way, 0.4 m when left out); the new `step_limit` leaves out doorways with a higher sill
  or change of level. The answer adds `walk`, `path`, `legs`, `through`, `doorways`, `steps`,
  `around`, `others`, `unused`, `clearance` and, to outside, `exit`; no way is `found: false` with
  `why`. `to_x`, `to_y` and `step_limit` without `walk "free floor"` are refused.
- `grid_measure what=route` with the new `along_walls` (metres) and a room gives `loops` (each a
  `path` and `length`) and `around`.
- `grid_measure what=graph` (new) gives `rooms`, `doorways` and `joins` of the plan, or of `floor`.
- `grid_view kind=plan` takes `route` ([from, to]) and draws that free-floor walk with the
  doorways it passes picked out.
- Two new tolerances, `walkProbe` (0.01 m) and `walkSampleStep` (0.5 m). No new code in the
  record.
