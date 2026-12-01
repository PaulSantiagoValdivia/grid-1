# 2026-12-01: a door states the ground it opens onto, and the front door starts on any floor (ARE-93)

## For people

- A door can say the level of the ground it opens onto, so a hillside house entered from the
  street on its top floor, or a stepped block entered at its top and its bottom, has its street
  doors taken as ways out instead of doors in mid-air. The door named as the front door is where
  the walk-through, the access routes and the way-out check start, on whatever floor it is
  (ARE-93).

## For agents

- The plan file: an opening may state `ontoGround`, the level of the ground it opens onto in
  metres from the plan's datum (the one `site.ground` and floor elevations use). It is read before
  the site's ground at that door; the door `front.opening` names is read as opening onto the
  ground at its floor unless its own level or the site's slope says otherwise.
- `grid_check`: a door out of a floor above the ground that opens onto ground at its floor is a way
  out, and the floor is checked from it (no `floor/no-exit`, `floor/no-stair` or
  `floor/not-checked-no-stairs` for it); its other doors out keep
  `opening/door-out-above-ground`, with the stated height when they state a ground. A door out of a
  floor at the ground whose stated ground lies more than 2 m below gets
  `opening/door-out-above-ground` with that height; a door whose stated ground lies under its foot
  is not `opening/below-ground`.
- `grid_measure what=route` and `what=access`: a route out leaves by such a door; the step at the
  entrance reads the door's stated ground, and says it even when the site states none.
  `grid_describe length=walk` walks the named front door's floor first.
- `grid_change_opening` takes `onto_ground` (metres, a door or doorless opening) and `front`
  (true names it the plan's front door, false takes the name off); a window is refused. No new
  code in the record.
