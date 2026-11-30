# 2026-11-30: the free wall length of each room (ARE-86)

## For people

- A take-off now gives each room's free wall: the length of its wall faces with no door, window
  or opening, which skirting could not say (it counted a window as wall). Ask for a margin to keep
  clear at every opening and corner (ARE-86).

## For agents

- `grid_takeoff` (by room) gives `freeWall` in metres on every room in `rooms` and a line "free wall"
  in its text; the new `margin` argument (metres, 0 to 5, 0 when left out) is taken off each end of
  each free stretch, at an opening and at a corner. `margin` with for=estimate or for=change is
  refused. No new code in the record.
