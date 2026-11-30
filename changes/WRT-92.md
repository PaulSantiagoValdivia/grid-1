# 2026-11-29: turned wings written square in their own frame, units round a circle, and clean walls between angled rooms (WRT-92)

## For people

- A wing at an angle is written square, as a unit, and turned: `place wing as a at 0,0 turn 30`
  (clockwise with the word, about a point with `about x,y`), or a whole row turned with `turn` on
  its `repeat` line. Its doors, windows and wall lines name its sides as the unit is written, and
  its walls come out as they do square, at any angle. `repeat hut 8 along arc radius 20 as h1`
  puts units round a circle, each facing the centre, for a crescent of houses or modules in one
  line. Polygon rooms turned by a script, their corners rounded to the centimetre, get the wall
  thickness the text states between them rather than one a few millimetres off it (WRT-92).

## For agents

- Rooms text: `place <unit> as <label> <where> ... turn <deg> [clockwise] [about x,y]` turns the
  unit once placed (degrees counter-clockwise; about the point written, else the point `at`
  names, else the south-west corner of the box round its rooms as placed); `turn` on a `repeat
  <unit> <n> <direction> ...` line turns the row as one. The unit's own door, window, opening and
  wall lines and its open sides name its sides in the unit's frame and are turned with it; lines
  outside it name the turned rooms' sides by the way they face (`se`, `nw`, ...). The answer's
  assumptions say each turn, its point and the way the unit's south side faces now.
- Rooms text: `repeat <unit> <n> along arc radius <r> as <first label> [about x,y] [from <deg>]
  [every <deg> [clockwise]] [gap <t>] [mirror ...] [settings] [first ...] [last ...]`: the middle of
  each unit's south side on the circle (about 0,0 unless written), that side facing the centre;
  the first at `from` (east 0, counter-clockwise; 90 unless written), each next `every` degrees on,
  else as far as half of each unit's width and the gap (twice the outside wall unless written)
  take as a chord. Refused under `rooms/size` when two units side by side are wider than the
  circle or the units would go more than once round it, and under `rooms/syntax` for a line it
  cannot read (`at`, `of`, `align`, `shift` or `turn` on it, a radius of 0, `every 0`).
- Walls worked out from rooms text: between faces not square to the drawing, or a little out of
  parallel, a gap within `roomsFaceSkew` (0.02 m) of a thickness the text states is a wall of
  that thickness, a wall line's first; such a pair no longer warns `rooms/wall-from-gap`.
- No new code in the record.
