# WRT-96: a row of rooms by count, and a row respaced to a new count

## Outcome

An agent writes twenty cubicles along a corridor, eight bedrooms on each side of a hall or six
classrooms on a floor as one line of rooms text, not one line a room and not a unit written for
the one row: how many, their name, use and depth, and either the width each room has or the strip
the row fills (a length, or as long as a named room), placed beside a room as any room is, each
with a door to a named room, or open to it. The read-back gives the line again while it still
writes the plan (the text a plan was written from is kept, WRT-87). Raising the row to 26 is one
call, `grid_respace_row row=cub count=26`, or one word changed in the line: the answer says the
width each room gets (narrower, when the row fills a strip; the same, with the row longer, when
each room has its width), how long the row is, and what the new count breaks: a line naming a
room the row no longer has, a row running past the end of its corridor, a door no longer fitting,
anything the text is refused for. `dry_run` measures it and writes nothing.

## Design

- `packages/floorplan/src/rooms/roomRows.ts` (new): the line
  `rooms <id> <n> "<name>" <use|-> <w> x <d> [inside|centre|outside] <where> [runs <side>]
  [fill <length> | fill <room>] [<room words>] [door|opening to <room> [<opening words>]]`
  read into its words (`roomRowOfWords`), and each room's room line and opening line made from
  them (`roomRowLines`). Rooms are `<id>-1` … `<id>-<n>`, their doors `<id>-<k>-door`; `{n}` in
  the name is the room's number, and a name without it gets the number after it. The first room
  goes where the line says; each next one on the `runs` side of the one before, lined up with it,
  so the wall between two is worked out as any other. `runs` is left out: east for a row placed
  north or south of a room or at a point, north for one placed east or west of a room; a row
  running west or south starts at the far end of the room it is placed beside. The row's id names
  the whole row on later lines (`north of cub`), as a unit's label does. `open to <room>` is the
  room line's `open <room>`. The door's words are the opening line's, after `between <room k> and
  <room>`; `centred` when it gives no place; the row's id among them names each room (`opens into
  cub`). A door comes last on the line: every word after it is the door's.
- Fill: the size along the row is written `*` with `fill <length>` or `fill <room>` (that room's
  inside length along the row). The compiler's own fill rounds (WRT-55, the secant over its
  rounds) work the width out, so the row ends where the strip does with the walls between.
- `compile.ts`: the `rooms` line read in `statement`, its room lines through `readRoom`/`addRoom`
  and its opening lines with the floor's, its row recorded among the floor's rows (so a row that
  runs past its corridor, or a room placed beside it, is said as `rooms/row-overrun` is today) and
  its label set; the answer says each row's count, width, depth and length (a guess line), and the
  result carries them as `roomRows`. A `rooms` line inside a unit is refused, as other lines a unit
  does not hold are.
- `packages/floorplan/src/rooms/respace.ts` (new): `respaceRoomRow(text, row, count, { keep })`,
  pure: the row's line (every line writing that row, one per floor) given the new count; with
  `keep: 'width'` a filling row keeps the width each room had (its `*` becomes that width, its
  `fill` goes), with `keep: 'length'` a row of stated widths keeps its length (its width becomes
  `*` with `fill <length it had>`). Both texts are compiled; the answer is each row's figures
  before and after and what the change breaks, each one sentence.
- `packages/cli/src/mcp/roomRowTool.ts` (new): `grid_respace_row` (`row`, `count`, `keep`,
  `dry_run`): reads the plan back as rooms text (`describeRooms`), respaces it and writes it with
  `writeRoomsIntoProject`, so the plan, its stamp and its change log are written as
  `grid_write_rooms` writes them. Refused, writing nothing, when the text has no such row or the
  respaced text is refused. Registered in `serveTools.ts` after `grid_write_rooms`'s tools.
- Words: new sentences in `messages/en.ts` and `es.ts`. Docs: `docs/rooms-first.md` (a section
  and the grammar's topic, word for word with `roomsGrammar.ts`), `docs/tool-server.md`.

Decisions taken alone: the line's first word is `rooms`, never `row` (CNT-47's item rows keep
`row`); a row's rooms are numbered from 1 by the row's id, so a row that grows keeps its ids; the
read-back gives the row line back only through the kept text: a plan edited room by room since is
read back room by room. No new convention in `types/floorplan.ts`.

## Done

- `packages/floorplan/src/rooms/__tests__/roomRows.test.ts`: a row of stated widths, one filling a
  length and one as long as its corridor; runs west and north; open to a room; doors to a named
  room; the ids, names and the row named by its id; refusals (no count, a `*` with no fill, a fill
  with a width, `runs` along the placing side, inside a unit, an id taken); the read-back gives the
  line again; respacing up and down, `keep`, a line naming a room taken off, a row overrunning its
  corridor.
- `packages/cli/src/mcp/__tests__/roomRowTool.test.ts`: the tool respaces a written plan, answers
  the width, writes nothing with `dry_run`, refuses an unknown row.
- `tools.test.ts`, the tool list, the grammar's test, the message files' tests, `ownWords`,
  tolerances and the contract tests; typecheck, lint, build and the scoreboard (no count moves).
