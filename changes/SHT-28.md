# 2026-11-30: one floor on one page, with your words and its key (SHT-28)

## For people

- `grid sheet --layout drawing --floor <id>` now prints that floor alone on one page, as large as
  the paper allows at the scale: your words for the floor from the sheet file and the drawing's
  key stand in the foot beside the title block, with the notes on the plan kept and no list of
  room areas. A six-storey building no longer needs a sheet of every floor to read one floor with
  its words.

## For agents

- `grid_sheet` with `layout` `drawing` and `floor` makes that floor's one page: the paragraphs of
  `sheet.floors[<floor id>]` (or the sheet file's) first in the foot's notes, then the key the
  floor's picture carries (uses, finishes, phases, tags, points), when it has one. The scale and
  paper that fit count the foot's key. Without `floor`, every floor is drawn as before.
- No new code in the record.
