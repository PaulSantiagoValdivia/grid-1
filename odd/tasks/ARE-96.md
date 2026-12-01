# ARE-96: an outdoor share can count toward a gross figure, measured to the outline

## Outcome

A person states a rule that counts part of an outdoor space, such as half of each balcony. Today
the share goes beside the net only and is taken of the room's floor inside its walls. Now, when
the call asks, the share is added to a gross figure instead of (or as well as), and is taken of
the outdoor room's outline: its floor with the whole of each wall it lies on. A balcony of
5.32 m² inside its walls that is 6.54 m² to its outline counts half of 6.54 m² when asked so.

- `grid_areas` `outdoor_rules.<kind>` takes two more optional fields: `into`, `net` (the default,
  as before), `gross` or `both`; and `measured_to`, `floor` (the default, as before) or `outline`.
- A rule that counts into `gross` gives the gross internal and the gross external area with the
  counted floor added (`outdoor.weighted.withGross`), beside the gross figures and never in them.
- With neither field given, every figure and sentence is as it was.

## Design

- `geometry/areas.ts`: `OutdoorWeight` gains `into` and `measuredTo` (library names). The weighted
  figure's kinds gain `measured` (the floor the share is taken of), `into` and `measuredTo`;
  `weighted` gains `withGross` (`{ internal, external }`, null where a gross figure is not
  known), null when no rule counts into gross. `withNet` holds only the rules that count into the
  net. A flat's own weighted figure counts the rules that count into the net.
- The outline of an outdoor room is its floor pushed out across the whole of every wall it lists
  (`toWallOutline` in `geometry/partyWalls.ts`, the way `overItsWalls` does for a roof), worked out
  only when a rule asks for it. A room drawn with no walls of its own has its floor for outline.
  When the pieces cannot be joined the floor is used and a note says so.
- `cli/src/mcp/outdoorRulesArg.ts` reads the two fields; `readTools.ts` words the lines. New
  sentences go in `messages/en.ts` and `es.ts`.
- No new tolerance, no new code in the record, no convention.

## Done

- Tests in `geometry/__tests__/outdoor.test.ts` (library) and the `outdoorRules` tool test: gross
  with the outline share, the floor share still as before, a net-only rule unchanged, both.
- `docs/areas.md` and `docs/tool-server.md` say it; fragment `changes/ARE-96.md`.
- Typecheck, lint, build, the touched test folders, ownWords, tolerances and contract tests.
