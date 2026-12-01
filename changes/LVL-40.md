# 2026-12-01: a floor slab that cuts into the storey below is named, and sections stop rooms at it (LVL-40)

## For people

- Where a floor stands at an elevation that puts its slab inside the height of a storey below it,
  over that storey's rooms (a split-level house whose living floor sits half a level up over the
  garage), `grid check` says so: both floors, where the slab stands, and each room under it with
  the clear height left and the height it would otherwise have. A section draws those rooms up to
  the slab and labels them with what is left, not with their storey's or their own height, and
  says so under the drawing. Walls stated floor to floor, into the slab, are not said (LVL-40).

## For agents

- New code `floor/slab-in-storey` (`worth-a-look`, on the upper floor): the slab of that floor
  (its floor's outline less its voids, at its elevation, its `slab` else 0.25 m thick) overlaps on
  plan, by more than `stackShift` across, a room of a lower floor of the same building whose top
  (its floor, its `floorOffset` and its stated `height`, else its storey's clear height) passes the
  upper floor's level by more than `sameFloorLevel`. One line per pair of floors, naming up to three
  rooms with their clear height under the slab's underside and their height without it, the rest
  counted. Voids, open-air outdoor space and stair and lift rooms are left out. Only when some
  floor states its `elevation`. `floor/walls-past-floor` is unchanged and may be said beside it.
- `grid_view kind=section` (and `planSection`): a room under such a slab has `height` = the clear
  height left under it, and a new optional `slab: { floor, height }` on its `section.rooms` entry
  (the floor whose slab it is under, and the height it had without it). A new listed (not dashed)
  `assumed` note of kind `room-height` names those rooms; they are no longer in the note for rooms
  that state no height.

## Codes

| `floor/slab-in-storey` | {thing} has its slab inside the storey of a floor below it | a slab that stands at or over the top of the rooms under it |
