# 2026-12-01: a wall taken down and rebuilt in its place, the rooms on it kept (CMD-88)

## For people

- A wall can be taken down and rebuilt in its place, thicker or like for like, in one step:
  `grid edit rebuild --wall w-rear --thickness 0.3`. It stands before and after the work, so the
  rooms on it stay existing, keep their ids and stay in every check and area; plans draw it new
  over its old faces, dashed; the comparison before and after the work says "taken down and
  rebuilt in its place, from 0.20 to 0.30 m thick"; and the take-off lists the wall taken down
  and the wall rebuilt by thickness, with no floor to make good where it stood (CMD-88). A plan
  that already holds a demolished wall and a new one in its place reads the same way, and so does
  a plan written from a before and an after where a wall only got thicker.

## For agents

- New tool `grid_rebuild_wall` (`plan`, `wall`, `thickness`, `keep`, `out`), the verb `rebuild` of
  `grid edit`: the wall keeps its id and becomes `new` at `thickness`; its old self is added as
  `<id>-before`, `demolished`; the doors and windows in it that state no phase are marked
  `existing`; its centre line stays, or the face toward the room `keep` names. Refused: a wall
  that is already new or to be demolished, curved, a dividing line, a base's wall, or a `keep`
  room on neither face. The answer's data gains `rebuilt` (`wall`, `old`, `thickness`, `was`,
  `rooms`, `openings`, `carried`).
- Reading: a demolished wall and a new wall in its place (ends within the new tolerance
  `rebuiltEnds`, 0.01 m, along one line, the thinner centre line inside the thicker wall) are one
  wall rebuilt. A room or opening on either is no `room/phase-wall` or `opening/phase-wall`, and
  each state (`planInState`, the reading tools' `state`) reads it against the wall that stands
  then. In the library, `wallRebuilds`, `rebuildsInPlace` and `wallsAsTheyStood` in
  `geometry/rebuilds.ts`.
- `grid_diff since=phase`: the change line of a rebuilt wall reads "Wall "<id>" is taken down and
  rebuilt in its place, from <a> to <b> m thick." and the wall is compared under one id.
- `grid_takeoff for=change`: lines `demolish:wall:<kind>:<t>:rebuilt` ("Walls taken down to be
  rebuilt, <kind> <t> m thick") and `new:wall:<kind>:<t>:rebuilt` ("Walls rebuilt in place, ...")
  in place of the plain wall lines for such a wall; no `make_good:floor` for it.
- `grid_phase_from`: a wall whose only change is in its place (its thickness) keeps the rooms and
  doors on it that are the same in both plans existing, rather than new beside `<id>-before`.
- No new code in the record.
