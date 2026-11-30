# 2026-11-29: the first change that makes building work says how to make it a survey fix instead (CMD-64)

## For people

- Fixing a surveyed plan after it was marked as it stands, without saying it is a correction,
  made the fix building work: a door moved along its wall became a new door with its old self
  kept, to be demolished. The first such change now says that it was taken as the work, and that
  undoing it and making it again as a correction fixes the survey instead, with every phase kept
  (CMD-64).

## For agents

- `grid_change_opening`, `grid_change_wall`, `grid_move_room_side`, `grid_mirror`,
  `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_square_scan`,
  `grid_fill_room` and `grid_add_opening` (and their `grid edit` verbs): in a plan that states
  phases and has no part new or demolished yet, a change made without `correction` that makes
  one adds a line to `guessed` (and "Guessed: …" to the text), key `edit.phases.firstWork`: the
  change is the first building work, and `grid_undo` then the same change with `correction` makes
  it in place instead. Once work stands, or with `correction`, on a plan with no phases or a
  fit-out, and on every other tool, the answer is as before. No new code in the record.
