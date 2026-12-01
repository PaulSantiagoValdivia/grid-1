# CMD-77: name rooms by their number everywhere

## Outcome

A person who speaks only in room numbers ("2.04") can use them wherever a tool takes a room: a
room is named by its id, by the number the plan states for it, or by its name when that is
unique. A name that fits no room, or fits several, is refused with the rooms listed as the person
reads them, `2.04 Open office Marketing (r204)` (number, name, id), so the next call can name
one. The room schedule's CSV keeps the number the plan states in its `number` column and Grid's
own running count in a column of its own, so the two are never mixed in one column.

## Design

- `packages/cli/src/mcp/toolkit.ts`: `roomArg` (the one place a call's room is checked) resolves
  an id first, then a stated number, then a unique name (capitals and spaces at the ends do not
  count). A number or name that fits more than one room is refused, listing them, never guessed.
  The refusal for no match ranks rooms by id and by number, and lists a numbered room as
  `number name (id)`; a room with no number is listed as before. `roomIdIn` is the same lookup
  without the refusal, for the places that pass a room on to a command that refuses in its own
  words. `thingArg` (a measure between two things) falls back to it for a room.
- `packages/cli/src/mcp/readTools.ts`: a view crop's term also reads a stated number.
  `grid_find`-style queries are untouched.
- `packages/cli/src/mcp/itemTools.ts`, `finishesTool.ts`, `phaseTools.ts`, `parkingTools.ts`: the
  rooms they pass on are turned into ids first with `roomIdIn`.
- `packages/cli/src/quantities/schedule.ts`: the CSV's `number` column holds the stated number
  (empty for a room that states none) and a `count` column holds Grid's count, both only when some
  room states a number; a plan that states none is written as before. The tool's text and the
  sheet are not changed.
- Two new sentences go in `messages/en.ts` and `es.ts`; no new tolerance, no change to
  `types/floorplan.ts`, no new message code in the record.
- Decision: a number is matched as written (capitals ignored, ends trimmed), not by digits, so
  "2.4" does not stand for "2.04"; the refusal's nearest rooms still suggest it.

## Done

- Tests: rename, measure and view crop name a room by its number and by its unique name; a number
  shared by two floors and a name shared by two rooms are refused with both listed; the refusal
  lists `2.04 Open office Marketing (r204)`; the CSV's `number` holds only stated numbers and
  `count` Grid's count.
- Typecheck, lint, build, the ownWords, tolerances and contract tests, the folders changed.
