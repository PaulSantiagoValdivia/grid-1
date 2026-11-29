# CMD-63: point agents to grid_takeoff for columns and parking bays

## Outcome

An agent that wants to know how many parking bays or columns a plan holds finds `grid_takeoff`
from wherever it looks first: the listed descriptions and the answers of `grid_count`,
`grid_find`, `grid_areas` and `grid_describe`, and the guide for agents, which gains a section on
structure and the site. It never has to count them from the plan file.

## Design

- `tools/list` gives only a description's first sentence, cut at 300 characters. So the pointer
  goes in the first sentence of the four tools, and `grid_takeoff`'s own first sentence names
  parking bays and columns. Its whole description gains a sentence on the columns, which it
  counts already and never said.
- The four answers add one line on a plan that draws columns or parking bays (on the floor asked
  for), naming what is there. A plan with neither answers as before. The line is text only; no
  data field or schema changes.
- No line in CSV, in `grid_describe` as=rooms (it is written back), length=line or walk, or
  for=person (a person's text names no tool). None when `state` is passed, because the take-off
  has no state and counts the building after the work.
- `grid_count` and `grid_find` keep their kinds: they do not ask of parking bays. The take-off's
  count is of bays drawn in the plan, not the figure a site car park states.
- The line's words are in `messages/en.ts` and `es.ts` (draft). One helper in
  `quantities/takeoff.ts` chooses the key, from the same functions the take-off counts with.
- The guide (`guide/guide.ts`, written to `docs/agent-guide.md`) gains `## Structure and the
  site`, with rooms text the guide test compiles. No new convention, code or tolerance.

## Done

- A new test, failing first: the listed descriptions of the five tools; the answers' line on a
  plan with columns, with bays and with both; none on a plan with neither or in the forms above.
- Tests: guide, tool list ceilings, tools, languages, ownWords, tolerances.
- typecheck, lint, build and the scoreboard (not written).
