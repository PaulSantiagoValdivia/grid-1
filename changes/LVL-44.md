# 2026-12-01: each flight of a stair in its own flat or in the common parts (LVL-44)

## For people

- A stair whose rooms are in different flats is measured as two stairs. In a house with a flat on
  the ground floor and a duplex above, the common stair on the ground floor stays in the common
  parts and the duplex's own stair rooms are in the duplex's area, counted on the floor they rise
  from, instead of the whole stair counting once in the common parts. Stair rooms of one flat, or
  all in the common parts, still count once (LVL-44).

## For agents

- Areas: a stair or lift room over one below is counted with it only when both are in the same
  flat or both in no flat. A room of another owner is a stair of its own: it is in the net on its
  own floor and in its flat's area, the stair rooms over it of the same owner are counted with it,
  and its room record carries `ownStair` (`floor`, `room` of the room below, `owner` and
  `belowOwner`, each a flat's id or null for the common parts). A note says so for each, naming
  both rooms, their floors and who each is in. On a plan that lists no flats nothing changes.
- `grid_areas` gives `stairs` on a plan that lists flats and has a stair room or a stated stair:
  each with `kind` (`room` or `flight`, a stair the plan states), `id`, `name`, `floor` (a stated
  stair's lower floor), `room` (a stated stair's room it leaves from), `flat` (null for the common
  parts), `area` (a stated stair's footprint, which adds no floor) and `countedIn` (the `floor`,
  `room` and `flat` the net counts it in, or null when no net figure holds it). The text lists them
  under the flats. The flat rule (`rules`) says a stair room of another flat than the one below is
  a stair of its own.
- No new code in the record.
