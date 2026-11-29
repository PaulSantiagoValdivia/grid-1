# CMD-64: a survey fixed without recording it as work

## Outcome

An agent that fixes a surveyed plan after it was marked existing (`grid_start_works`), without
passing `correction`, is told so on the first change that makes work. Moving a surveyed door
along its wall today makes it new work and keeps its old self, to be demolished, and the answer
only says that the door is new work: nothing says the change could have been a correction, or
how to take it back. After this change the answer of the first change that turns the survey into
building work says, as a guess Grid made, that it took the change as the work because the plan
states phases, and that if it fixes the survey instead, `grid_undo` takes it back and the same
change with `correction` makes it in place. Until the design starts (no part new or demolished
yet), every change that would make work is the first one, so a run of survey fixes keeps being
told; once work stands in the plan the line is no longer added, so a design session is not
filled with it.

A change made with `correction` is unchanged: it was already made in place with every phase
kept. A plan with no phases, a fit-out on a base, and the tools that take no `correction` (the
phase marks themselves, the buildings, fixtures and the rest) answer as before.

## Design

- `packages/cli/src/mcp/writeTools.ts`, `writeChange`: an optional fourth argument,
  `{ correctable: true }`, given by the tools that declare `correction` (the eleven of
  `phaseTools.test.ts`'s list). After the patch is made the work (`asWork`), when the tool is
  correctable, `correction` was not passed, the plan states phases, it had no part new or
  demolished before the change and has one after it, the guess line is added to `guessed`
  (text "Guessed: …" and `data.guessed`). No new field in the answer: `guessed` is already "what
  the request left open and Grid chose", which is what this is.
- Why a flag on the call and not the tool's name: `writeChange` does not know which tool calls
  it, and a tool without `correction` (a building placed again, a phase set) must not be told to
  pass it.
- Why not "no phases until the design starts" as a rule: `grid_start_works` already says "from
  now on a change is the work", and a first design change right after it (a wall moved) has to
  be work, as the WRT-73 tests hold. Taking the first change as a correction would make the first
  piece of design disappear into the survey. Grid cannot tell a fix from a design change by its
  shape, so it keeps the rule and says what it chose, with the way back.
- The words: one key, `edit.phases.firstWork`, in `messages/en.ts` and `messages/es.ts`, said
  through `say('en', …)` as the edits' answers are.
- Docs: the **Corrections** paragraph of `docs/plan-file.md` and the phases paragraph of
  `docs/tool-server.md` (which also gains `grid_fill_room`, missing from its list).
- Changelog fragment `changes/CMD-64.md`. No new message code, no new tolerance, no new
  convention, nothing under `packages/floorplan/src/rooms`.

## Done

- `packages/cli/src/mcp/__tests__/phaseTools.test.ts`: a surveyed door moved along its wall
  without `correction` right after `grid_start_works` answers with the guess line naming
  `grid_undo` and `correction`; after `grid_undo` the same move with `correction` keeps the door
  existing with no `-before` copy; a second change once work stands adds no line; the same move
  with `correction` adds none; `grid_set_phase` adds none. These fail before the change.
- `ownWords.test.ts` (no English sentence added outside the message files) and, as no code
  changes, not `contract.test.ts`.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run scoreboard` (not written).
