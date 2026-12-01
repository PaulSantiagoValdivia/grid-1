# ARE-88: a parking bay has a kind, and the counts go by kind

## Outcome

- A bay can say what it is for: `standard`, `ev`, `accessible`, `parent-child`, `motorcycle`,
  `compact` or `van`. An agent sets it with `grid_set` (`kind` on bays by id) and no longer
  folds it into the bay's number.
- `grid_takeoff` and `grid describe` count each floor's bays by kind (for example 26 standard, 4 EV) next
  to the count by number. A bay that states no kind counts as `standard`.
- The drawing marks a bay's kind with a small letter symbol beside its number, so a kind shows
  on the plan and on a sheet.
- A plan whose bays state no kind answers as it did: no kinds line, no new field.

## Design

- `types/floorplan.ts`: `BaySchema` gains an optional `kind`, an enum of `BAY_KINDS_STATED`
  (a new exported list). It extends C29; no new convention number. The rooms-text bay sizes
  (`car`, `small`, ...) are a different thing, a size starting point, and are not touched.
- `geometry/parking.ts`: `FloorBays` gains `kinds`, a list of `{ kind, count }` in the fixed kind
  order, present only when some bay on the floor states a kind. `bayKindOf(bay)` gives the kind a
  bay counts as. `bayKindSymbol` gives each kind's one short symbol.
- `geometry/floorplan.ts`: `PlanBay` carries `kind` (null when none) and its symbol; the viewer's
  `scene.ts` draws the symbol, `bayLabels` stays as it is.
- CLI: `BayCount` in `quantities/takeoff.ts` carries `kinds`; `grid_takeoff` words them in a new
  `takeoff.bays.kinds` message and lists them in its structured answer; `describe` (people form and
  agent form `BAYS 30 ... kinds ev 4, standard 26`) does the same from `describe/facts.ts`.
- Messages go in `messages/en.ts` and `es.ts`; the English-sentence counts in `ownWords` follow.
- Not done here: `grid_place_bays` and the rooms text `bays` line (the rooms folder is another
  change's); a kind is set after placing, with `grid_set`.

## Done

- floorplan tests: the schema reads a kind and refuses an unknown one, the counts by kind, unchanged
  counts without a kind, the drawing's bay carries its kind.
- cli tests: takeoff and describe show kinds; `grid_set` sets a kind on 30 bays by id.
- viewer test: the symbol is drawn.
- the tolerances test, ownWords and the result contract tests, then typecheck, lint, build and scoreboard.
