# 2026-12-01: shelving and its shelf metres (CNT-68)

## For people

- Runs of shelving: a new item kind, `shelving`, single or double sided, with how many shelves
  high it is. Grid totals the shelf metres for the plan, each floor, each room and each zone, so
  a library's or an archive's headline figure comes from the plan (CNT-68).

## For agents

- New item kind `shelving` (a fixture; `bookcase`, `bookshelf`, `shelves` read as it) and library
  entries `shelving` (0.90 × 0.30, 2.00 high) and `shelving-double` (0.90 × 0.60, 1.50 high).
- New optional item field `shelving`: `{ "shelves": <whole number ≥ 1>, "sides": 1 | 2 }`; `sides`
  unstated is read as 1. Shelf metres = width × shelves × sides.
- `grid_add_item` takes `shelves` and `double_sided`; `double_sided` without `shelves` is refused.
- `grid_measure what=shelving` (with `room`, one room or zone): the shelf metres per plan, floor,
  room and zone, each run's length, shelves and sides in `answer.items`, the runs of `shelving`
  that state no shelves in `answer.unstated`.
- The `joinery` kind's description no longer names shelving.
- No new code in the record.
