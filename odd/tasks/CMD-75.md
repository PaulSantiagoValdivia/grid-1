# CMD-75: zones marked inside one open room, by an outline or a share of it

## Outcome

- An agent asked to mark the parts of one large open room ("the lounge's dining, bar, work and
  window zones") does it with one call per zone to `grid_mark_zone`, without drawing a wall: the
  room it is in, the zone's name, its use, and where it is, either
  - an `outline`, its corners in plan metres, anywhere inside the room, or
  - a `share` of the room, a strip taken from one of its sides (`side`), by `depth` in metres
    from that side's inside face or by `share`, the part of the room's floor it takes (0.25 is a
    quarter).
- The zone is a zone as Grid already reads them (CNT-8, `partOf`): every reader that measures,
  counts or draws a zone reads it with no change of its own. `grid_areas` gives its area under
  its room and counts it in no total; `grid_measure what=seats` and `grid_count` give the seats,
  desks and covers standing in it; the drawing fills it by its use and names it; the sheet draws
  it with its name and area and keeps one row per room in its table.
- The answer says the zone's area, the share of its room it takes, and the seats, desks and
  items standing in it, so the agent does not count by hand. A zone marked again by its id is
  drawn anew (its old dividing lines go), and `remove` takes a zone and its own dividing lines
  out, leaving its room as it was.
- An outline that leaves the room, crosses itself, or overlaps another zone of the room is
  refused by name with the figure, and nothing is written.

## Design

- No new convention, field or tolerance. A zone is a room that names its room in `partOf`,
  bounded by the room's walls where it runs along them and by dividing lines of its own
  (virtual walls, thickness 0) elsewhere, as `grid_merge_rooms zones=true` already writes them.
  A line only zones list divides no room (`geometry/zones.ts`), so the room is unchanged.
- `packages/cli/src/edit/zones.ts`: the change (`markZone`, `removeZone`). The zone's polygon is
  the outline as given, or the room's outline clipped by a line square to the chosen side (the
  depth for a share found by halving, to the area wanted). Each edge of the polygon that lies on
  a side of the room's inside outline lists that side's wall; every other edge becomes a
  dividing line, and where it ends on a wall's face it runs on to the wall's centre line, as a
  merge's and a split's lines do, so the corners Grid works out are the ones given. The zone's
  walls are listed counter-clockwise (C3). A curved wall in the zone's outline is refused, as the
  other room edits refuse one. The figures in the answer come from the plan after the change,
  through `planAreas` and `seatingCounts`, the measures the reading tools use.
- `packages/cli/src/mcp/zoneTool.ts`: `grid_mark_zone`, through `writeChange` as every change
  is; `serveTools.ts` only registers it. It changes the plan, so it is in the edit group by its
  hint; that list's ceiling in tokens goes from 23,600 to 24,000 for it, and the tool count from
  72 to 73.
- Words: the tool's help in `zoneTool.ts`; the edit's answer lines in `edit/zones.ts`, counted in
  `ownWords.test.ts` as the other edits' are. No new message code.
- Not in this change: a zone line in rooms text (the rooms-text compiler is another change's),
  zones drawn round a set of items, and a zone over two rooms.

## Done

- `packages/cli/src/edit/__tests__/markZone.test.ts`: a 30 × 19 m hall with chairs and tables gets
  a bar zone by outline in its middle, a window zone by a share along its north side, a dining
  zone by depth from the south and a work zone by an outline in a corner: each is a zone of the hall (`roomZones`), its area is the one
  asked for, `planAreas` keeps the hall's net and counts no zone in it, the seats in each zone
  match the chairs standing in it, and `validatePlan` finds nothing new. Refusals: an outline
  leaving the room, one overlapping another zone, a zone of a zone, a share of 1 or more; each
  writes nothing. Marking again by id replaces; `remove` restores the plan.
- `packages/cli/src/mcp/__tests__/zoneTool.test.ts`: the tool marks a zone in a project's plan
  and answers its area and seats; `grid_areas`, `grid_measure what=seats` and `grid_count` read
  it as a zone; the drawing names it and, coloured by use, fills it by its own; the sheet's room
  table keeps one row per room; the check finds nothing new.
- `npm run typecheck`, `npm run lint`, `npm run build`, the changed test folders,
  `ownWords.test.ts`, `tolerances.test.ts`, `contract.test.ts`, and `npm run scoreboard` (no
  count worse).
