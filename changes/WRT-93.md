# 2026-11-30: the bearing of any wall in words (WRT-93)

## For people

- Asking which way a wall faces now gives its bearing in degrees in the answer, for every outside wall, and for one wall of your choice, inside or outside.

## For agents

- `grid_measure what=facing` lists "Bearing of each outside face" per wall stretch (wall, metres along it, the way it faces, bearing clockwise from the plan's stated north). It takes `wall`: one wall only; a wall with no outside face gets the bearing of both its faces in the text and in `insideWalls` (`side`, `faces`, `bearing`) in the data. An unknown wall is refused. No new code in the record.
