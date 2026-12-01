# 2026-12-01: typical floors and unit types that keep their copies linked (LVL-37)

## For people

- A plan can now say which floors are copies of one typical floor, or which rooms run through
  floors as one core, and which groups of rooms are one unit type placed several times, mirrored
  or not. A change made to one copy, a lift shaft moved, a door widened, a room split, a fixture
  moved, is made on every other copy where that part still stands the same, and the answer says
  which copies it reached and which it did not. One floor or one placement can differ on purpose
  (its own parts), and one unit can be taken out of one copied floor while the others keep it
  (LVL-37).
- Floors are named in ranges in floor order: `l04-l33`, `f1,f3,l10-l12` or `all`.

## For agents

- New tool `grid_link` (after `grid_set_levels`): `action` `floors` (a typical floor over
  `floors`, optionally only `rooms` of its first floor), `unit` (a unit type from `placements`,
  each `"<id>: <room> <room> ..."` with `mirror east-west|north-south`), `own` and `share` (parts
  kept as a copy's own, or shared again; a room takes the walls, doors and windows only it has),
  `remove` (rooms, or a unit type's `placement`, taken out with the walls no other room has, the
  doors into them and the fixtures in them, on the `floors` given only; not carried), `unlink`.
  It answers as every change does.
- The plan file gains `floorTypes` (`id`, `name`, `floors`, `rooms`, `own`) and `unitTypes`
  (`id`, `name`, `placements` each `id`, `floor`, `rooms`, `mirror`; `own`). Optional; a plan with
  none reads and changes as before.
- Every change tool's change is now made on each copy of what it changes (walls, rooms, openings,
  fixtures, and parts added on one floor), on a plan that names types. Its text gains "Made on the
  copies too (typical floors and unit types, N in all): ..." and, under what it could not keep,
  "Not made on N copies where the part no longer stands as it does here ...". A change of the
  whole plan (mirror, turn) is not carried.
- New tolerance `linkedPlace` (0.01 m): how near two copies' points stand.
- No new code in the record.
