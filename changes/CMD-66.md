# 2026-11-29: every write and edit says when the outside outline moved (CMD-66)

## For people

- When a change makes the building bigger or smaller outside, or changes its outline, the answer now says so, with the sides that moved and the overall size before and after, whether or not a brief is kept beside the plan (CMD-66).

## For agents

- The verdict of every edit, `grid edit`, `grid_write_rooms` and `grid write` (dry run too) and of a scan written again ends, when the outside outline or overall size changed, with a sentence such as `The outside outline moved: out 1.30 m to the north. Overall size to the outside faces of the walls: ... → ...`; a change within the same size says the floor added or taken away; a mirror or a turn says only a change of size. `grid_undo`, `grid_restore` and the change log carry it in their verdict. Nothing is added when the outline stayed. Tell the person the new size when it is there.
- `grid_tidy` and `grid tidy --json` gain `outside`, a list of the same sentences, empty when the outline stayed.
- The core exports `outsideChange(before, after, options)`. No new code in the record.
