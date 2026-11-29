# 2026-11-29: the items standing in a room a merge, split or new use changes (CNT-63)

## For people

- Knocking two furnished offices into a meeting room, splitting a furnished room or giving one
  another use now says what furniture and fixtures stand in the rooms it makes ("8 × desk"), and
  can take them out in the same request, or only some kinds of them. A split says which items its
  new wall would run through, and can set them clear of it (CNT-63).

## For agents

- `grid_merge_rooms`, `grid_split_room` and `grid_rename_room` (with a new `use`) name the items
  standing in each room they make, counted by kind, in `guessed` when they are kept. New
  arguments: `items` (`keep`, the default, or `remove`; on `grid_split_room` also `move`, which
  sets each item the new wall runs through on the side its middle is on, clear of the wall) and
  `item_kinds` (the kinds `items` is for; the others are kept). `item_kinds` without `items`, a
  kind that stands in none of the rooms, and `items` on a rename that gives no new use are
  refused, and nothing is written. `grid_split_room` names the items its new wall runs through
  whatever `items` says.
- The answers carry `standing` when an item stands in a room the change makes: per room, `room`,
  `name`, `items` (the ids standing in it), `kept`, `removed` and `moved`.
- No new code in the record.
