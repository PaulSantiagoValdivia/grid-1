# 2026-11-29: a roof over part of a floor (LVL-31)

## For people

- A floor's roof can stand over part of the floor: only the part with nothing above it, a list of
  rooms, or an outline. A mono-pitch roof over a single-storey extension at the back of a
  two-storey house now rises across the extension alone, and nothing of it shows under the first
  floor: the house's walls and rooms keep their own heights. Where the rest of the floor has
  nothing above it either, Grid lays its flat roof there beside the stated one. The 3D view, the
  GLB, OBJ and IFC files, sections, elevations, the headroom figures and the take-off all read it
  (LVL-31).

## For agents

- `floors[].roof` takes an optional `over`: `"open"` (the part of the floor with no floor of a
  higher level over it), `{ "rooms": [ids] }` (those rooms of the floor and their walls) or
  `{ "outline": [[x, y], ...] }` (that outline), exactly one of `rooms` and `outline`. Unstated,
  the roof stands over the whole floor, as before. The roof's eaves then run round that part's
  rectangle, so its pitch, ridge and run are the part's; only walls whose ends lie in that
  rectangle and whose middle lies in what it covers, and rooms the greater part of whose floor
  does, are cut to it. A wall with no height takes the roof's top only inside the rectangle (under
  `open`, none does: each takes its floor's height).
- `grid_set` takes `roofOver` for one floor: `open`, `rooms <id> ...`, `outline x,y x,y x,y` or
  `whole` (takes `over` off). Changing the roof's words keeps its `over`.
- The envelope's roof (`planEnvelope`) lays the stated roof over what it covers; the rest with
  nothing above is one more level facet at the floor's clear height, also in `flat` (`pieces`,
  `bottom`). `floorRoofShape` gives `cover` (null over the whole floor), and `roofOverRoom` says
  whether a room is under the roof. `roomHeadroom` of a room outside it has `underRoof: false`.
- Rooms text has no words for `over` yet: `grid describe --as rooms` gives a floor whose roof states it as a `raw floor` line, which keeps it, and writes no roof line for it.
- New code `floor/roof-over-misplaced` (`worth-a-look`): a room `over` names that is not a room of
  the floor (it is left out of what the roof covers), or a roof that covers none of its floor (it
  is not laid).

## Codes

| `floor/roof-over-misplaced` | {thing} has a roof over a part of the floor that is not there | a roof whose over names rooms of its own floor, or an outline over some of the floor's walls |
