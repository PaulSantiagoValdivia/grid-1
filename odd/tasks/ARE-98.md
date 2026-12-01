# ARE-98: routes from many rooms to many targets in one call

## Outcome

An agent asked "how far is every bedroom from the lounge and the staff base", "which kitchen is
nearest each studio" or "the walk from every room on this floor to the nearest way out" gets one
table from Grid in one call, never a route call per room or a route engine of its own:

- `grid_measure what=route` takes many starts (`from_rooms`, a list of room ids, or `from_use`,
  every room of a use, on `floor` when given) and many targets (`to_rooms`, `to_use`, or `to` as
  before: a room id or `outside`). With `nearest` each start keeps only its nearest target by
  walked length; to `outside` it is always the nearest way out.
- The answer is one table, a row per start and target: from, to, the walked length, the
  narrowest door or opening on the way and its width, and the doors, openings, stairs and lifts
  it goes via, with the route's points on the drawing in the data. `format=csv` gives the same
  table as comma-separated values.
- `at_most` is the person's own figure for the longest walk: each row says whether it is within
  it, said as "your figure", and the rows over it are counted. It checks no rule.
- `picture` returns the floor drawn with each route as an arrow and its length beside it, drawn
  as the plan's own routes are drawn, on a copy of the plan that is never written.
- The brief takes a reach wish (`reach`): every room of a use or name within a walk of the
  nearest room of another use or name, or of the nearest way out ("every bedroom within 25 m
  walk of a staff base"). Like every other wish it is measured after every change and said met
  or missed, with the longest walk and the rooms over the figure.

## Design

- `packages/cli/src/quantities/walked.ts`: `Walked` gains `points`, the walk's points on the
  drawing in order (start, each doorway's two faces, end), worked out where the length is.
- `packages/cli/src/quantities/routeTable.ts` (new): `routeTable(survey, request)` resolves the
  starts and targets (ids, a use, `outside`), walks each pair through `routeBetween` (so every
  row is the route `what=route` gives for that pair), keeps the nearest per start when asked,
  and gives rows with length, narrowest passage, vias, floors and points. `routeTableCsv` and
  `routeTableLines` write it; `routeArrows` gives the sketch lines (each a route with its
  arrowhead, `routeHead`) and the tags of their lengths for the picture.
- `packages/cli/src/mcp/readTools.ts`: the new arguments on `grid_measure`, in a block of their
  own before the single route, which answers as before when none is given.
- `packages/cli/src/brief/brief.ts` and `lines.ts`: `reach`, a list of wishes `{ from, to,
  within, level, source, quote }`, read, written, changed by place (`reach[0]`) and measured by
  `routeTable` with `nearest`. `grid_write_brief`'s description names it.
- Words for the person go to `packages/floorplan/src/messages/en.ts` and `es.ts`.
- Decisions: the table's routes are `routeBetween`'s, one call per pair, so a row never differs
  from the single route; the picture draws one floor, the starts' floor (`floor`), and a route
  that leaves that floor is listed and not drawn; the table answer has no body-width check
  (`width` with many routes compares the narrowest doorway only and says so). The sheet page is
  left for a later change.

## Done

- `packages/cli/src/quantities/__tests__/routeTable.test.ts`: many starts to many targets, the
  nearest of a use, to outside, the CSV, points that begin and end at the route's points, a
  start with no way.
- `packages/cli/src/mcp/__tests__/routeTable.test.ts`: the tool call in each form, its
  refusals, `at_most` said as "your figure", the picture returned.
- `packages/cli/src/brief/__tests__`: a reach wish met and missed, written and read back.
- build, typecheck, lint, vitest on the folders changed plus ownWords, tolerances and contract
  tests, `npm run scoreboard`.
