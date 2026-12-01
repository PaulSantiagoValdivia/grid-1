# WRT-97: taped lengths and walls placed by their face, written in rooms text and through a tool

## Outcome

An agent drawing a survey from a tape writes what was taped where it writes the rooms: `taped
kitchen north 4.215` for a side, `taped kitchen sw to ne 5.120` for a diagonal, any corner to any
corner (`north.2/east to sw`), each kept in the plan's `taped` list (C15) and set against the
drawing after every run, as `grid check` and every change already do. A wall the tape placed by
its face says so on its wall line (`wall kitchen north face`, `wall between kitchen and hall face
kitchen`), so a thickness guessed or changed later grows away from that room (C1, reopened by
HND-11). The read-back writes both again (`grid_describe as=rooms`), so a plan holding them still
reads as rooms first; what it cannot word is given raw (`raw taped {...}`, a raw floor).

An agent with a plan already written records, changes or takes off taped lengths with one call,
`grid_record_taped`, by the same words (`lines`, or `room`, `side`, `from`, `to`, `length`), and
the answer gives each one taped against drawn. The grammar every agent reads (`grid_write_rooms`'s
`rooms`, `grid://guide/rooms`, `docs/rooms-first.md`), `grid_check`, `grid_describe` and
`grid_write_rooms` name taped lengths and faces, so no agent has to find them in the plan's schema.

## Design

- `packages/floorplan/src/rooms/taped.ts` (new): the `taped` line read into its words
  (`tapedOfWords`): `taped <room> <side> <length> [within <m>] [id <id>]` or `taped <room>
  <corner> to <corner> <length> [within <m>] [id <id>]`. A side is a compass word, or
  `<side>.<k>` when more than one of the room's sides faces that way, counted from the west, then
  the south, as an opening line counts them. A corner is `ne`, `nw`, `se` or `sw` (the one corner
  where a side facing north, or south, meets one facing east, or west), or two side words with a
  slash, `north.2/east`. `within` is the entry's own `tolerance`; the length may carry its unit.
- The words are set on the plan as drawn (`tapedEntry`), the same for a line and for the tool:
  the room's outline (`roomOutline`, along its inside faces) is cut into its straight sides, each
  side named as above, each with the walls its stretches lie along. A side is the side's first
  wall (the taped check measures the whole outline along that wall's face); a corner is the two
  walls that meet there, in the order written. A room id is the plan's; under a `floor` line a
  room written on several floors may be named as on that floor. A curved side has no word: it is
  written `raw taped {...}`, the plan file's own record.
- `compile.ts`: `taped` lines are kept (`TapedLines`) and set once the rooms are drawn, like the
  note lines; `raw taped` among the raw kinds. A wall line takes `face [<room>]`: the wall is
  placed by its face toward that room (on `wall <room> <side>`, the room's own; on `wall between
  <a> and <b>`, `<a>` unless named). The walls are worked out as before; at the very end each such
  wall is written by that face (`face: left|right`, its ends moved half its thickness), so every
  step before reads centre lines and the reading moves them back (`placedBy`). A face on a dividing
  line, or naming a room the wall does not stand beside, is refused.
- `read.ts`: the taped lines after the notes, each checked by setting its words on the plan again
  and given raw when they do not give back the same record; a wall with `placedBy` gets `face` on
  its wall line (the floor goes raw, as before, when that does not give it back).
- `grid write` keeps the file's taped lengths when the text writes none, and the text's replace
  them when it writes some, as the note and stair lines do (`command/write.ts`, one line).
- The tool, `grid_record_taped` (`packages/cli/src/mcp/tapedTool.ts`, its change
  `packages/cli/src/edit/taped.ts`): adds entries from `lines` or its own arguments, takes them
  out by id or by their place in the list (`#2`), and answers with each one recorded and the
  table of each taped against drawn that every change's answer carries. It comes after
  `grid_set_facts`: like a fact, a taped length changes no part of the building.
- The texts: a new grammar topic, "survey", in `roomsGrammar.ts` (so `docs/rooms-first.md`), the
  compiler's header, and a sentence each in `grid_check`, `grid_describe` and `grid_write_rooms`.
- Decisions: the tool records taped lengths only; a wall is placed by its face through rooms text
  (`grid_write_rooms`), since an edit that re-places a wall by its face needs the patch to restate
  the file's wall, which no edit does yet. In a phased text a taped line naming a room only the
  work demolishes goes with that room's state, as other lines do.

## Done

- `packages/floorplan/src/rooms/__tests__/taped.test.ts`: a side, `.k` sides, corners by `ne` and
  by `a/b`, a diagonal agreeing with the drawing, refusals naming the room's sides and corners, a
  floor's room id, `raw taped`, `face` on an outside wall and between two rooms keeping the room's
  size when the thickness changes, the read-back giving both back.
- `packages/cli/src/mcp/__tests__/tapedTool.test.ts`: `grid_record_taped` records by lines and by
  arguments, takes out by id and by place, refuses what it cannot set and answers with the table.
- The grammar test writes the survey topic's example; `tools.test.ts` holds the new tool's place;
  `ownWords`, tolerances and contract tests pass; typecheck, lint, build and scoreboard pass.
