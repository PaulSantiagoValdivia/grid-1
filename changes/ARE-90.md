# 2026-12-01: garden levels, outdoor steps and ramps, retaining walls and pools as hollows (ARE-90)

## For people

- A garden on a slope is drawn as it is built: each site thing may state its level (a sunken
  terrace, a deck, a lawn, a path) and the ground is cut or filled to it; steps and a ramp join
  two outdoor levels, with the steps' risers worked out as a stair's and the ramp's slope; a
  retaining wall states the ground either side and the ground steps down at it; a pool has a
  depth. The plan marks each spot level and level, the section draws the ground through them,
  names each site thing it crosses and draws a pool as a hollow, and a full-height gap in a low
  wall is a way through, no longer "too small for a person" (ARE-90).

## For agents

- `site.things[]` takes `level` (any thing), `levels` (`[first, last]`, steps and a path),
  `risers` (steps), `sides` (`{ left, right }`, a retaining wall) and `depth` (a pool); steps may
  be a walking line with a `width`. `grid_change_site` takes `level` on any thing and
  `from_level`/`to_level`, `risers`, `left_level`/`right_level` and `depth`; `bank`, `bottom`,
  `slope` and the shelf stay a pond's or lake's. `grid_measure what=site` adds "The garden's
  levels" and `levels` in its data (`steps`, `retainingWalls`, `setAside`). A section adds
  `things` and crosses each pool as `water`; the plan's marks add `spots`. A door or opening from
  its wall's foot to its top is no longer `opening_too_small_to_pass` for its height. A new
  tolerance, `retainingWallDrawn`. No new code in the record.
