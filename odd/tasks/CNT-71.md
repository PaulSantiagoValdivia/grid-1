# CNT-71: a table and its chairs, a counter and its stools, one seating set

## Outcome

A chair or a stool drawn at a table, a desk or a counter belongs to it. `grid check` reads the
table and its chairs, or the bar and its stools, as one placement: the seat is no longer named as
standing in its own table's clear floor, a chair tucked under its table no longer stands "in" it,
and the clear floor the table keeps is measured from the outer edge of its seats on that side, so
a bar's 1.20 m in front of it starts behind its stools. A seat in another table's or another
item's clear floor is still named, and so is anything (a wall, another item) in the set's outer
clear floor. `grid_measure what=seats` lists the sets.

## Design

- One new module, `packages/floorplan/src/geometry/seatingSets.ts`, pure and on its own:
  - `seatingSets(entries)` pairs each seat (a `chair` or a `stool`) with the table, desk or
    counter (`table`, `desk`, `counter`) it stands at: on the same floor, its footprint within the
    new tolerance `seatAtTable` (0.5 m, the same reach the seats count already takes for a cover)
    of the host's, whichever way the seat is turned (chairs are often drawn unturned, and the
    cover count reads no turn either). The nearest host wins; ties go to the plan's order. Items hung above the cut take no part.
  - `setClearanceZones(host, seatFootprints, zonesOf)` gives the host's clear floor moved out past
    its seats: on each side where it keeps clear floor, the seats that stand in that side's zone
    (and a counter's own drawn `stools`) set how far out the zone starts. A curved host keeps its
    own zones (its seats are still its own).
  - It takes the footprints and the zone function from its caller, so it imports nothing from
    `items.ts` and no import cycle is made.
- `items.ts` (`itemIssues`) only reads the sets: an `item/overlap` between a seat and its own host
  is left out (two chairs in each other are still named); a host's clear floor is its set's; a
  seat's own clear floor and its host's ignore the set's own members.
- No new code, no new wording, no new schema field and no new convention: the membership is read
  from the drawing, as the cover count already is. The same `item/clearance-blocked` sentence
  names what is in the set's outer clear floor.
- `packages/cli/src/quantities/seats.ts`: the seats answer gains `sets` in its data (each host
  with its seats) and one line counting them. Its English sentence count in `ownWords.test.ts`
  goes up by one.
- The tolerance goes into `geometry/tolerances.ts` and `docs/tolerances.md`; `docs/library.md`
  says what a seating set is under what Grid checks.

## Done

- `geometry/__tests__/seatingSets.test.ts`: bar stools in a bar's 1.20 m front clear floor, a
  chair at a desk in its clear floor and chairs tucked under a dining table are not named; a wall
  inside the set's outer clear floor (past the stools) is; a stool in another counter's clear
  floor and a chair beyond the reach in a desk's clear floor are still named; two chairs of one set in each other
  are still named. These fail before the change.
- The seats answer test lists the sets.
- vitest on the touched folders, `ownWords`, `tolerances` and the contract test; type check,
  lint, build and the scoreboard.
