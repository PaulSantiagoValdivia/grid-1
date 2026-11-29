# ARE-83 Count beds, and the area per bed

## Outcome

An agent or a person measuring a scheme of bedrooms (student rooms, a ward, a hotel floor) reads
its beds and the area per bed from Grid, without counting them by hand:

- `grid_schedule of=flats` gives each flat's beds, each type's beds in the mix with the area per
  bed, and the beds of all flats with their area per bed, as text, data and CSV (a `beds` column).
- `grid_areas` and `grid_compare` give the area per bed (gross internal, gross external, net,
  lettable) with no figure asked for, from the beds counted in the plan, and the support area per
  bed: the net of the rooms that hold no bed, over the beds. A figure the person gives, or the
  brief's, still wins, as before.
- `grid_compare`'s table says each option's beds beside its bedrooms.

## Design

- `packages/cli/src/quantities/beds.ts` (new): `planBeds(survey)`, the one count. A bed item
  (furniture of kind `bed`) is one bed, in the room that holds the middle of its footprint
  (`itemRoom`, a zone counted in the room it is part of). A room used as a bedroom with no bed
  drawn holds one bed, so a plan drawn without furniture still has its beds. Per room, per floor,
  for the plan, with how many came from the furniture and how many from bedrooms, and its rule.
  Decision: one bed item is one bed whatever its size (a double bed is one bed, not two places),
  so a ward or student scheme counts as people count it; the rule says so.
- `quantities/schedule.ts`: `FlatScheduleRow.beds`, `FlatMixRow.beds` and `perBed`,
  `FlatSchedule.total.beds` and `perBed`; the CSV gains a `beds` column.
- `quantities/lettable.ts`: `peopleRatios` takes the bed count beside the seating count; with no
  `beds` figure given, the counted beds give the area per bed, as the counted covers and desks
  already do, once the plan draws a bed. A ratio of beds for the whole building also carries
  `per.support`. Decision, taken while building: a plan of bedrooms with no bed drawn (a home)
  says its beds in the mix and the comparison but gets no ratio of its own, so a home's answers
  stay as short as before (the tool server's answer-length test holds them under 4,000
  characters); a figure of beds given, or a bed drawn, gives the ratio.
- `quantities/compare.ts`: `OptionRow.beds`; `mcp/lettableAnswer.ts` and `compare.ts` pass the
  count in; `mcp/readTools.ts` words the new figures (the flats schedule, the compare line, the
  output schema).
- Words: new keys in `packages/floorplan/src/messages/en.ts` (and draft `es.ts`), nothing worded
  in the CLI files beyond what the counts already allow.
- No new convention in `types/floorplan.ts`, no new tolerance, no new message code. The rooms
  text and its compiler are not touched.

## Done

- `packages/cli/src/quantities/__tests__/beds.test.ts`: bed items counted per room and zone, a
  bedroom with none counted once, a bedroom with two beds counted twice, the totals.
- Schedule tests: a flats plan's rows, mix and total carry beds and area per bed; CSV has the
  column.
- Lettable tests: with no figure, counted beds give the area per bed and the support area; a
  given figure still wins.
- The tool's answer for `grid_schedule of=flats` and `grid_compare` says the beds.
- Checks: typecheck, lint, build, vitest on the folders touched plus `packages/cli/src/mcp`,
  `command` and `sheet`, the own-words and contract tests, the scoreboard unchanged.
