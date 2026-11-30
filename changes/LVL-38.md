# 2026-12-01: a door on each floor of a wall that rises through floors (LVL-38)

## For people

- A lift or stair core written once, as walls that rise through every floor, can now hold a door
  on each floor. A door can name its floor, and its sill is measured from that floor, so it keeps
  to its floor when the floors' heights change. An opening pattern on the core repeated on the
  floors above puts one door on each floor at that floor's level, where before every copy was
  refused as overlapping the first. Adding a door to a room on an upper floor of the core puts it
  on that room's floor, clear of the doors below it (LVL-38).

## For agents

- An opening takes an optional `floor`: one of the floors its wall stands on (its own, or one it
  rises `through`). Its `sill` is then measured from that floor's level. Every reading tool, the
  drawings, the 3D, the exports and the checks read it, with the patterns, as a plain opening with
  its sill from the wall's own floor; the plan file keeps `floor`. Unstated, nothing changes.
- An opening pattern on a wall through floors places its copies for the floors of `floors` the
  wall stands on on that same wall, each raised to that floor's level (ids
  `<pattern>-<floor>-<n>` as before), and no longer refuses them as `pattern/overlaps-opening`.
  Copies that share a stretch of the wall at the same height as another opening are still refused.
- `grid_add_opening` with a room on a floor above its wall's own, on a wall through floors, writes
  the opening with that `floor`, holds its height to that floor's part of the wall, and counts
  only the openings at that height in the free stretches it gives. `grid_change_opening` counts
  only those too when it resizes an opening on such a wall.
- New code `opening/floor-not-on-wall` (`worth-a-look`): an opening names a floor its wall does
  not stand on; its sill is read from the wall's own floor, and the finding names the floors the
  wall stands on.

## Codes

| `opening/floor-not-on-wall` | {thing} names a floor its wall does not stand on, so its sill is read from the wall's own floor | floor naming one of the floors its wall stands on: its own, or one it rises through |
