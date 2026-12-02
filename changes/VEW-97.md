# 2026-12-01: a 3D file's origin and scale are set (VEW-97)

## For people

- A GLB can be written with its zero at the middle or corner of the ground floor, at the front door
  or at a point you name, and at a scale such as 1:50 or a factor, so a model for a table or a game
  scene lands where it is wanted (`--origin`, `--model-scale`).

## For agents

- `grid_export` of a glb takes `origin` (`plan`, `centre`, `corner`, `door` or a point "x,y" in plan
  metres) and `modelScale` ("1:50" or a factor). Height 0 is the ground floor's level. The root node
  carries the move and the scale, and `gridExport` in its extras and in `asset.extras` says the
  origin, the ground level and the factor. Left out, the file is as before. Other formats refuse
  both; an origin `door` with no outside door on the ground floor is refused. No new code in the
  record.
