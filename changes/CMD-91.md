# 2026-12-01: one change over many rooms or openings, brief lines left out when unchanged, and a floor added on any plan (CMD-91)

## For people

- Many rooms change in one go: knocked into one, each split, a side of each moved, each given a
  new use or name, or numbered in turn (101, 102 ... from west to east), picked by id or by what
  they are, as a search picks them. Many doors or windows take the same change in one go too.
  Each such change is undone in one step (CMD-91).
- A change no longer repeats every line of the brief: it lists the lines it moved and the lines
  missed, and counts the rest (CMD-91).
- A floor can be added on top of any plan, laid out like one of its floors, not only on a plan
  that records its buildings (CMD-91).

## For agents

- New tool `grid_change_rooms`, after `grid_set_finishes`: rooms by id in `rooms`, or picked by
  `floor` and `where` as `grid_find` picks them; then `merge`, or `split_side` with `split_size`
  (`split_name`, `split_use`), or `side` with `by`; and `use`, `name` (`#` is the room's place in
  the order) and `number_from` (`number_step`), in `order` (`found`, `west-east`, `east-west`,
  `south-north`, `north-south`). One patch, written once and undone once; its data adds `rooms`
  (the ids picked) and `numbers` (`{ room, number }`). A room that cannot take the change refuses
  the whole call, named, with nothing written.
- `grid_change_opening`: `opening` is no longer required; `openings` (ids), `floor` and `where`
  pick several, each given the same change in one patch, and the data adds `openings`. `room`
  and `side` still move one opening only.
- Every edit tool's text lists the brief's lines the change moved and every line missed, and one
  line counting the rest ("Lines met or open as they were before the change, left out: 3 (2
  met)"), or one line when none moved and none is missed. `brief.lines` in the data still holds
  every line.
- `grid_add_storey`: `building` is optional on a plan with no building record; the floor goes on
  top of the plan's floors, and floors the plan only implied are written into `floors`. A plan
  with buildings still needs `building`.
- No new code in the record.
