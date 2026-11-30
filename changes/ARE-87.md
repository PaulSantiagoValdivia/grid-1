# 2026-11-30: doors and windows counted and found by kind, type and side (ARE-87)

## For people

- Ask how many garage, sliding or roller doors a plan has, how many doors take a named type, or
  how many openings face each side of the building, and colour them by the same words: six
  garage doors are one count, sixty dock doors of one type are one group, and the docks on each
  side are one count by side (ARE-87).

## For agents

- `grid_fields`, `grid_find`, `grid_count` and a colour view know three fields of doors and
  windows: `opening kind` (as the plan states it or its type fills it), `opening type` (the
  type's name, else its id) and `side` (the way the outside wall it is in faces, as
  `grid_measure what=facing` says it; none inside). `door kind`, `window kind`, `door type` and
  `window type` name the same fields, unless the plan holds a fact of that name; `type` alone is
  still a room's. `by` `wall` already groups openings by wall.
- No new code in the record.
