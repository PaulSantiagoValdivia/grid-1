# 2026-11-28: retaining walls, sloping wall tops and open cuttings in rooms text (WRT-89)

## For people

- Rooms text can say that a wall holds earth back (`retaining`), and Grid works out how much
  from the ground or the raised garden behind it: the take-off lists it with the retaining walls,
  the section marks it, and a tall wall holding a hillside no longer lifts its storey or is asked
  about as taller than it. A wall's top can slope (`height 3 to 1`) or be given as a level
  (`top 0 to -2.5`), followed by the section, elevations, 3D and take-off. A ramp or cutting can be
  marked `open above`: no roof or slab over it, and dug out of the earth in section (WRT-89).

## For agents

- Rooms text: `retaining [<room>]`, `height <h> to <h>` and `top <level> [to <level>]` on wall
  lines, `open above` on room lines; a new grammar topic, "Earth and wall tops", in
  `grid://guide/rooms` and `grid_write_rooms`. New refusals under `rooms/syntax` (a `top` on a
  floor whose level is not known, a top at or below its floor, `retaining` on an open edge or a
  railing, a room named that the wall does not stand beside, two rooms at one level).
- Plan file: two optional wall fields, `retains` (`left` or `right`, seen from start to end) and
  `heightEnd` (the height at its end, `height` at its start). `open above` writes C26's
  `outdoor: "other"` with `roofed: false`.
- `grid_takeoff` and `for=estimate`: a wall stating `retains` is a retaining wall (its earth from
  the floor of the room on its earth side, else the ground at its ends, down to the other side's
  floor), whatever the shell says; a face onto an open cutting holds no earth. A sloping top is
  read through `wallTopProfile`, so wall areas, sections, elevations, 3D and IFC follow it.
- Checks: `wall/above-storey` and the height questions of `wall/size-question` leave out walls
  that state `retains`, and such a wall sets its storey's height only when every wall on the floor
  holds earth. No new code in the record.
