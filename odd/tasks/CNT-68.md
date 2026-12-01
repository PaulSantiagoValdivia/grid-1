# CNT-68: shelving with its shelf metres

## Outcome

An agent laying out a library, an archive, a shop or a store room can place runs of shelving and
get their shelf metres from Grid, instead of working them out by hand:

- A new kind, `shelving`, a fixture: a run of shelving, its `width` its length along the run (its
  length along the middle line when curved), its depth across and its height. It is drawn,
  raised in 3D, exported, counted and checked as every item is.
- Any item may state `shelving`: `shelves`, how many shelves high it is (a whole number, one or
  more), and `sides`, 1 for shelves on its front only or 2 for a double-sided run, reached from
  both its front and its back. Unstated, `sides` is read as 1 and said so. The field is optional
  and never defaulted: a plan that states none reads as before.
- `grid_measure what=shelving` gives the shelf metres, each run's length times its shelves times
  its sides, for the plan, each floor, each room and each zone (CNT-8) that holds any, and with
  `room` one room or zone with its runs. Each run is counted in the room, and the zone, that
  holds the middle of its footprint, as every count of the items reads it. A shelving run that
  states no shelves is named as not counted, never read as none.
- `grid_add_item` takes `shelves` and `double_sided`, so "a double-sided stack 4.5 m long, six
  shelves" is one call; `grid_set` already sets the field by id. Grid's library gains a single
  and a double-sided shelving bay (`shelving`, `shelving-double`), its own sizes.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `shelving` in a new `SHELVING_KINDS` list inside
  `ITEM_KINDS`, after the joinery; one optional field `shelving` on `ItemSchema`
  (`{ shelves, sides? }`), under C6 and C30 as CNT-62's fields are. No new convention. The plain
  words `bookcase`, `bookshelf`, `bookshelves`, `shelves` and `stack` are read as the kind.
- `packages/floorplan/src/geometry/shelvingKinds.ts`: the kind's registry entry, its own file so
  it stays apart from the other kinds being added: its outline and its spine along the middle.
- `packages/floorplan/src/geometry/shelving.ts`: `itemShelving`, one item's shelf metres from its
  figures, pure, so every reader counts them one way.
- `packages/cli/src/quantities/shelving.ts`: the totals per item, room, zone, floor and plan, and
  the answer of `grid_measure what=shelving`, its words in the message files (`shelving.*`).
- `packages/cli/src/mcp/readTools.ts`: `what=shelving` in `grid_measure`; `itemTools.ts` and
  `edit/items.ts`: `shelves` and `double_sided` on `grid_add_item`. No new tool.
- Rooms text (`packages/floorplan/src/rooms/`) is not changed here: an item stating `shelving`
  is read back in Grid's own terms, as any item rooms text cannot word is.

## Done

- `packages/floorplan/src/geometry/__tests__/shelving.test.ts`: the kind in the registry, the
  field read and refused (no whole number, sides other than 1 or 2), the metres of a single,
  a double-sided and a curved run.
- `packages/cli/src/quantities/__tests__/shelving.test.ts`: the totals per room, zone, floor and
  plan, a run in no room, a run stating no shelves named.
- `packages/cli/src/mcp/__tests__/shelvingTools.test.ts`: `grid_add_item` with `shelves` and
  `double_sided` then `grid_measure what=shelving` answers the metres.
- The registry, library, words and tool-list tests updated; typecheck, lint, build and the
  scoreboard unchanged.
