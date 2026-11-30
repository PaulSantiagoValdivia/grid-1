# 2026-11-29: the ground as one surface from spot levels, breaklines and pads (LVL-30)

## For people

- The site can state the ground's shape: breaklines, a line with its level at each point (the top
  and toe of a bank, a kerb, a lake bed's edge), and level pads, an area cut or filled flat (a house
  pad on a hillside, a terrace). With the spot levels they make one surface that bends along every
  breakline and lies flat on every pad, and the sections, the elevations, the 3D views, the GLB's
  ground and the ground-floor rule all read it, so a house on its pad stands on the ground and a
  section across a bank has a corner at its top and its toe (LVL-30).

## For agents

- `grid_set_site` takes `breaklines` (each `"x,y level x,y level ..."`) and `pads` (each
  `"level x,y x,y x,y ..."`), each replacing its list (`[]` for none), and `remove` takes
  `breaklines` and `pads`. The plan file keeps them in `site.breaklines` (`{ points: [[x, y,
  level], ...] }`) and `site.pads` (`{ points: [[x, y], ...], level }`). Lines that cross, a pad
  with no area and a `fall` beside them are refused by name; a spot level stated inside a pad is
  not met, and the receipt says how far off it the pad is.
- The section and facade answers say the ground runs "through the levels the site states (its
  spot levels, breaklines and pads)", where they said "the spot levels the site states".
- `sceneGround` gives `facets`, the ground's pieces cut to the surface's planar pieces, each with
  its own tilt, when the ground passes through spot levels, breaklines or pads; the GLB's ground is
  written from them. A new limit, `groundSplitsMost`, caps the points the triangles add. No new
  code in the record.
