# 2026-12-01: garden items: a fountain, a pergola, a planter and a garden bench (CNT-72)

## For people

- A garden's or a courtyard's things are items now, never walls: a `fountain`, a `pergola` (posts,
  beams along its length and slats across it), a `planter` and a `garden-bench`, placed by name
  with `grid_place_item` or `grid_add_item`, or by an `item` line of rooms text. Each is drawn in
  plan, raised in 3D and, standing in the open, seen in the elevations, and adds nothing to the
  walls a plan counts, measures, checks or exports (CNT-72).

## For agents

- Three new item kinds, `fountain`, `pergola` and `planter`, and four new library entries,
  `fountain`, `pergola`, `planter` and `garden-bench` (a `bench`). `water feature`, `raised bed`,
  `arbour`, `garden bench` and `park bench` are read as their kinds. A fountain and a planter are
  fixtures; a pergola is furniture that things stand under, so an item under it is not named as
  standing in it. An item of these kinds or a `bench` standing in no room is not named
  `item/outside-rooms`. The facade (`grid_view kind=facade`, `grid draw --facade`, the sheet's
  elevations) shows each one standing in no room or in outdoor space, each of its blocks a face
  of kind `item` with its `item` id, listed in the facade's `items`; it hides no wall, and the
  walls' planes and the building's outline are as before. Three new drawing sizes in the
  tolerance table: `pergolaPost`, `pergolaSpan` and `pergolaSlats`. No new code in the record.
