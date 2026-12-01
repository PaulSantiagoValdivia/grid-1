# 2026-12-01: measure from rooms to site things and boundary edges (ARE-94)

## For people

- Asking how far a villa, a room or a wall is from the beach, a fence, a pool or the plot's south
  edge now gives one figure, whatever floor the room is on. An edge of the plot is named by the way
  it faces ("the south edge") or by its number (ARE-94).

## For agents

- `grid_measure what=between`: `from` and `to` take a site thing's id from any floor (a site thing
  is never refused as an unknown thing, and a room upstairs no longer fails the same-floor check
  against it) and an edge of the site's boundary as `edge:south` (any of the eight compass
  points) or `edge:2` (its number). The answer's `from`/`to` are `{ kind: 'edge', id: 'edge:2' }`
  for an edge, and its text names it ("the south boundary"). When several edges face the same way
  the refusal lists their numbers; a plan with no boundary says so and names `grid_set_site`.
  `from` and `to` are no longer limited to id letters in the argument schema.
- No new code in the record.
