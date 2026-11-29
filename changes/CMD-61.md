# 2026-11-29: a diff picture fit to send to a client (CMD-61)

## For people

- The picture of what changed can now be sent on as it is: it has a title with the plan's name, the floor and the version it is compared with and when, a scale bar and the north (or "North not stated"); the changes and issues are numbered on the drawing and listed under it with the answer's numbers; a renamed room reads from its old name to its new one, a room added is labelled, a room moved gets an arrow and its distance, and a plan mirrored or turned is drawn and said so instead of looking like no change (CMD-61).

## For agents

- `grid_diff` and `grid diff --picture`: the picture carries a title (plan, floor, `marker <name> of <time>`, `commit <hash>`, `version <revision>` or the plan before its work), the turn's words in amber, a scale bar, `North not stated` when the plan states no north, and under the key the lines of `Changes` and `Issues` by the numbers the text gives them (alike lines one number, at most the 40 the text shows, with how many more). Each change's number is drawn at the parts it is about in a dark disc, each issue's as `!n` in a red box.
- A room's label on the picture: renamed, `Bedroom 2 to Study: 7.20 m²` (or with both areas when its size changed too); changed but not in size, `Hall: 5.33 m², size kept`, never `5.33 m² to 5.33 m²`; added, `Bathroom: added, 4.80 m²`. A room moved as it was gets an arrow from where it stood and its distance.
- A plan only mirrored or turned now returns a picture (it returned none), the turn said on it; the answer's picture line says what the picture holds.
- The core's `ComparisonMarks` gains `addedRooms` (labels, as `changedRooms`) and `moves` (room and how far east and north). No new code in the record.
