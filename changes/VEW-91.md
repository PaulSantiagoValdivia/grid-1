# 2026-11-28: ponds and lakes on the site, drawn and measured (VEW-91)

## For people

- A pond or lake can stand on the site with its normal water level, the top of its bank, a shelf
  under the water and the slope of its sides. Grid draws it as water on the site plan, in a
  section through it and in 3D, and measures it: its area, its shoreline, the shelf band, the
  area inside the top of its bank and its volume, in your units, with acres and acre-feet on a plan
  in feet. No lake has to be drawn as a room again (VEW-91).

## For agents

- `grid_change_site` takes `kind: "water"`: `points` round the shoreline at the normal water
  level and `level`, with `bank`, `bottom`, `slope`, `shelf_width` and `shelf_depth` when known;
  move, resize and remove work on it by id, and a bank below the water, a bottom above it or a
  shelf as deep as the bottom is refused with nothing written. Its answer gives `water`, each
  body's figures. The plan file holds them in `site.water` (`id`, `points`, `level`, `bank`,
  `bottom`, `slope`, `shelf`, `label`); `grid_set_site remove` takes `water` out.
- `grid_measure what=site` lists each pond or lake: its area at its water level, its shoreline,
  the shelf band, the area inside the top of its bank, the volume from its bottom to its water and
  from its water to the top of its bank; `levels` ("low high") adds the volume between two levels.
  The data's `water` holds the same.
- `grid_view kind=site` draws its water, the shelf's edge and the top of its bank dashed, its name
  and water level; a section through it draws its water down to its bed, and the 3D views and the
  GLB its water. Rooms text does not write it. No new code in the record.
