# 2026-11-28: counters and joinery, straight or curved, with stools, standing in a serving pass (CNT-62)

## For people

- A café's, a shop's or a bar's counter, a built-in bench and any other built-in joinery are now items of their own, straight or curved, with their length, height and stools. A curved bar is drawn, raised in 3D, exported and checked as the curve it is, never as a wall, so it no longer faults the room it stands in. A pass bench standing in the opening between a kitchen and a dining room no longer blocks its own pass (CNT-62).

## For agents

- The plan file: three new kinds, all fixtures: `counter`, `bench` and `joinery` (drawn with its label); `bar` and `bar counter` are read as `counter`, `banquette` as `bench`. Built-in entries `counter`, `bar-counter`, `bench` and `joinery`.
- An item MAY state `curve`, `{ radius, centre }`: the radius of its middle line in metres, its centre `behind` it (unstated) or in `front`. Its `size[0]` is then its length along that line and `at` the middle of it. Its footprint, symbol, 3D blocks and DXF block follow the curve; the checks measure it by convex pieces. `stools`, a whole number: stools drawn along its front, each `stoolSize` (0.4 m) across, raised in 3D and counted as seats by `grid_measure what=seats` (`from: "stools"`); a `bench` is now one seat per seat width. `pass`, an opening id: the opening it stands in as a serving pass is no way through for the routes and is never `blocked`, and the item gives no `item/blocks-doorway`, `item/blocks-window`, `item/outside-rooms` or `item/leaves-room` for it. All optional and never defaulted (C6, no new convention).
- `grid_add_item` takes `curve` (a radius), `curve_centre` (`behind` or `front`), `stools` and `pass`; it refuses a curve the item cannot be bent to and a pass the plan has no opening for, naming the nearest. Rooms text does not write them yet.
- Two new codes: `item/bad-curve` (an error: a radius no more than half the item's depth, or a length past a whole turn; the item is left out) and `item/pass-astray` (a warning: the item names an opening as its pass whose hole it does not reach into, or one the plan does not have; the opening is read as before). `item/pass-astray` is one of the codes `grid_add_item` answers `fits: false` for.

## Codes

| `item/bad-curve` | {label} has a curve it cannot be bent to | a radius more than half its depth, and a length no more than once round the curve |
| `item/pass-astray` | {label} is not in the pass it names | an opening of the plan, on its floor, whose hole the item reaches into |
