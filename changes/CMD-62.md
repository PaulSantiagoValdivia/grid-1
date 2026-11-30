# 2026-11-29: Grid ids in the DXF, and handles that stay put (CMD-62)

## For people

- The DXF now says which part of your plan each thing draws: walls, rooms, doors, windows,
  fixtures and the rest carry their Grid id, as extended data under the name `GRID`. After you
  change the plan and export again, what you did not change keeps its DXF handle, so the two files
  can be compared or merged. A joined wall outline gets a new handle when an edit changes which
  walls make it (CMD-62).

## For agents

- `grid export` and `grid_export` DXF: every model-space entity that draws a part carries XDATA
  `1001 GRID`, `1000` its kind (`wall`, `room`, `door`, `window`, `opening`, `item`, `column`,
  `grid`, `site`, `sketch`, `note`, `floor`), then a `1000` per id; a joined wall outline or fill
  lists several wall ids. `GRID` is in the APPID table. Handles are no longer 1, 2, 3 in file
  order: each is worked out from the floor, part, ids and entity type, so it holds across edits
  while those do. Dimension blocks are still `*D<n>`, `n` now worked out from what is measured.
  No new code in the record.
