# 2026-12-01: massing outlines reshaped on every floor, and massing drawn solid in 3D (ARE-92)

## For people

- A building still in massing (floors with an outline and no walls) is drawn in 3D as solid
  blocks, storey by storey, and the 3D view and its stills frame every floor outline, so a site of
  massing alone is no longer an empty picture and a wide outline is no longer cut off. A new tool,
  `grid_shape_outline`, moves, turns and resizes the outlines of all a building's floors at once
  (ARE-92).

## For agents

- New tool `grid_shape_outline` (after `grid_move`; 73 tools): `ids` (buildings or floors; every
  floor with an outline when left out), `scale` or `width` and `depth`, `turn` (degrees
  counter-clockwise) and `dx`, `dy`, made in that order about the middle of the box round every
  outline named. A floor with walls is refused by name (use `grid_move`); an unknown id, a floor
  with no outline and a call that changes nothing are refused. Its data adds `floors` and `centre`.
- `Scene3D.massing` (the core's `massingBlock`) is a massing floor's solid, from 0 to its clear
  height; `framedBounds` is what the 3D camera frames: the walls and every stated outline.
- No new code in the record.
