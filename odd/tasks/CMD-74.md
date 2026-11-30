# CMD-74: a room's fact read through a door, and its difference across it

## Outcome

An agent reads what the rooms on the two sides of a door hold without joining them by hand. A
pressure cascade, where every door is judged by the pressure on each side and the step between
them, is one call: `grid_find kind=door fields ["from room", "into room", "from.pressure",
"into.pressure", "across.pressure"]`, or `grid_count kind=door by "across.pressure"`, or
`grid_find where ["across.pressure < 10"]` for the doors whose step is small. The door schedule
gives the same figures with the door's direction: `grid_schedule of=openings across=pressure`
(and `of=doors`) says, for each door, the room it opens from with its value, the room it opens
into with its value, and the difference. Grid checks nothing against the facts: it reads them.

## Design

- `packages/cli/src/quantities/query.ts`:
  - Two fields on a door, `from room` and `into room`: the room on the side it opens from and
    the room it opens into, by id, `outside` where no room is. The direction is the plan's own
    `swing`, read the way the schedule's handing reads it (`opens into "Hall"`), so the two can
    never disagree. A door that states no swing, a window and a doorless opening have no
    direction, so both are missing and every field read through them is too: Grid never guesses
    which way a door opens.
  - A field read through a door, named `from.<field>`, `into.<field>` or `across.<field>`, where
    `<field>` is any room field Grid works out (`area`, `use`, `height`…) or a fact of the
    person's own (`pressure`, `properties.<name>`). `from.` and `into.` give that room's value;
    `across.` gives the value of the room it opens into less the value of the room it opens from,
    a number. A fact written as text with a number and a unit (`"15 Pa"`) is read as its number
    when both sides give the same unit; otherwise, or with no room on a side, the difference is
    missing. A through field is a Grid field of its own (`Field.through`), so every condition,
    group, sum and refusal the query tools already have applies to it unchanged.
  - A field that is not a room's (`wall kind`), a field of coordinates, a through field inside
    another, or `across.` of a field that is not a number (`across.name`) is refused, saying why.
- `packages/cli/src/mcp/readTools.ts`: `grid_schedule` takes `across`, a room field or fact by
  name, only with `of=openings` or `of=doors`. Each door's row (each door of a type, for
  `of=doors`) gains `across` in its data (`field`, `from`, `into`, each `{ room, value }`, and
  `difference`), its line in the text says it after the door's handing, and the CSV gains five
  columns. The words are in `en.ts` and `es.ts` (grid_schedule answers in the person's language).
  `grid_find`, `grid_count` and `grid_fields` say the new names in their descriptions.
- No change to the plan's schema, no new convention, no new message code and no tolerance: the
  through fields only read what the plan states.

## Done

- `packages/cli/src/quantities/__tests__/queryThrough.test.ts`: on a small cleanroom suite with a
  pressure fact on each room, the from and into rooms of each door, a fact and a Grid field read
  through it, the difference across it (as a number, as text with a unit, and missing with
  mismatched units, an outside side or no swing), conditions, groups and sums on it, and each
  refusal. It fails before the change (the field names are unknown) and passes after.
- `packages/cli/src/mcp/__tests__/scheduleAcross.test.ts`: through the tool server, `grid_find`
  and `grid_count` on the through fields, and `grid_schedule of=openings across=pressure` and
  `of=doors` giving the rows' data, text and CSV; `across` refused with another `of`.
- `ownWords.test.ts`, the contract test, typecheck, lint, build and the scoreboard (no count moves).
