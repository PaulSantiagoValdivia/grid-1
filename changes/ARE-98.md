# 2026-12-01: routes from many rooms to many targets in one call, and a reach wish in the brief (ARE-98)

## For people

- The walk from every bedroom to the lounge and the staff base, from each studio to its nearest
  kitchen, or from every room of a floor to the nearest way out is now one table from one call:
  from, to, how far it is walked, the narrowest door on the way and what it goes through, also as
  CSV and as a picture with each route drawn as an arrow with its length. Your own longest walk
  ("at most 45 m") is set against every row and said as your figure.
- The brief takes "every bedroom within 25 m walk of a staff base" (or of the nearest way out),
  and says after every change whether every room is, the longest walk and the rooms over it.

## For agents

- `grid_measure what=route` takes a table of routes: starts as `from_rooms` (ids) or `from_use`
  (on `floor` when given), or one `room`; targets as `to_rooms`, `to_use` or `to`; `nearest` keeps
  each start's nearest target; `at_most` is the person's own longest walk; `format=csv` and
  `picture` (a PNG of the floor with each route as an arrow and its length). The answer is
  `{ table: true, from, to, nearest, walked, rows, unreached, yours?, width?, narrower?, csv?,
  picture? }`, each row `{ from, to, length, narrowest, via, floors, points, found, withinYours }`,
  longest first, each the route a single call gives. `x`, `y`, `start` and `end` are refused beside
  a table, and the table's arguments on any other `what`. A table walks at most `routeTableMost`
  (2000) routes. A single route's answer adds `points`, its walk's points on the drawing.
- `grid_write_brief` takes `reach`: `[{ from, to, within, level, source, quote }]`, `from` and
  `to` a room's name or a use, `to` also `outside`; its lines have `wish: "reach"` and
  `where: "reach[0]"`, and `add`, `remove` and `update` take it. No new code in the record.
