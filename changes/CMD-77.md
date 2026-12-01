# 2026-12-01: rooms named by their number everywhere (CMD-77)

## For people

- Wherever you name a room, its number works: "rename 2.04", "measure 2.04", "view cropped to
  2.04". A room's name works too when no other room has it. A number or name that fits several
  rooms is refused with the rooms listed as `2.04 Open office Marketing (r204)`, and one that
  fits none is refused with the nearest rooms listed the same way (CMD-77).
- The room schedule's CSV keeps the numbers the plan states in its `number` column and Grid's own
  running count in a `count` column beside it, so the two are no longer mixed in one column. A
  plan that states no room number has the schedule it had (CMD-77).

## For agents

- Every tool argument that names a room (`room`, `with`, `to`, `against`, `rooms`, `between`,
  `opens_into`, `seen_from` and the rest) takes the room's id, else the number the plan states for
  it, else its name when exactly one room has it (capitals and spaces at the ends are ignored). A
  view's `crop` term reads a number first, then a name. `grid_measure what=between` and the
  rooms of `grid_add_item`, `grid_move_item`, `grid_remove_item`, `grid_set_finishes`,
  `grid_set_phase` and `grid_add_bays` read them too.
- A word that fits several rooms is refused (`not-in-plan`) with "fits N rooms" and each listed
  as `number name (id)`; a word that fits none lists the nearest rooms, ranked by id and by
  number, a numbered room as `number name (id)`, an unnumbered one as `"id" ("name")` as before.
- `grid_schedule of=rooms format=csv`: when any room states a number, the header is
  `number,count,room id,...`: `number` is the stated number (empty for a room that states none),
  `count` Grid's running count. With no stated number it is `number,room id,...` as before. The
  rows of the tool's data (`number`, `roomNumber`) are as before.
- No new code in the record.
