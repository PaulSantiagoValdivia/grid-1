# 2026-11-29: room edits carry a curved wall that lies on one side of the change (WRT-91)

## For people

- Stretching a plan, moving a side of a room and splitting a room now work on plans with curved
  walls: a bay, an apse or a round pavilion that lies wholly on one side of the change moves
  whole with it, or stays as it is, instead of the edit being refused. "Make the house 30 cm
  deeper" works with a bay on the front (WRT-91).

## For agents

- `grid_stretch` carries a curved wall whose two ends are both beyond the line: its ends and its
  centre move by the distance, its sweep and the openings along it stay, and the answer says
  "Curved wall … moved whole". One with an end each side of the line is still refused with the
  curved-wall words.
- `grid_move_room_side` carries a curved wall in the side or with both ends on it (a bay between
  two pieces of a front, an apse on a nave's end wall), said the same way. A side that is only a
  curve, or a curve with one end on the side, is still refused. A bay in line with a straight
  side is part of that side when the side is named by its compass word, and the sides listed in
  a refusal name a curve by the way its chord faces.
- `grid_split_room` splits a rectangle with a curve in one side when the new wall stays clear of
  the curve; the curve goes to the part it lies in. A new wall on or across it is refused with
  the curved-wall words. No new code in the record.
