# 2026-11-30: a unit that holds several floors and its stair, and a home that spans them (WRT-94)

## For people

- A townhouse, a maisonette or a duplex is one unit in rooms text: `unit th flat "Townhouse"
  "House {n}" floors 2`, its ground storey's rooms, a `storey 2` line and the upper storey's
  rooms, with the stair written once and `through top`. Placed or repeated on the ground floor,
  each upper storey stands on the next floor written, over its own house, so a row of houses keeps
  one pitch and the same party walls upstairs as downstairs, and every house is one home whose
  bedrooms and area count both floors (WRT-94).

## For agents

- Rooms text: `floors <n>` on a unit line (2 to 10) makes the unit a home on n storeys. Its lines
  up to the first `storey 2` line are its lowest storey; `storey <k>` starts each next one, in
  order, each written in the unit's own frame. `through <k>` or `through top` on a room line of
  such a unit stands the room on every storey up to that one, in the same place, and the storeys
  above name it as their own room (in a unit with no floors `through` is still refused).
- `place` and `repeat` of such a unit stand the lowest storey on their floor and each next storey
  on the next floor written after it, moved exactly as the storey below; the floor's own lines are
  read after them and may name the placement's label. The answer's assumptions say once a line
  where each storey went (`storey 2 of the 4 units 'th', '1' to '4', stands on floor 'first'`).
- A flat type with floors writes one flat per placement whose `rooms` are those of every storey,
  the stair on each floor too (`first-stair-1`), so `grid_schedule of=flats` and `grid_areas`
  count every bedroom and the whole area.
- Refused under `rooms/syntax`: `floors` that is not a whole number from 2 to 10, a `storey` line
  in a unit with no floors or out of order, a storey with no room of its own, `through` not above
  the room's own storey or past the top, a floor that takes a storey and copies a floor, and, for
  now, a unit with floors turned (`turn`) or repeated round a circle. Refused under
  `rooms/unknown-floor`: a placement whose storeys run past the last floor written.
- No new code in the record.
