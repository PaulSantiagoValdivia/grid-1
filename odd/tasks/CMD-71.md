# CMD-71: describe every output field and state its unit

## Outcome

An agent that asks for a tool's output schema (`grid_help` with a tool name) finds a description
on every field of the answer, and on every number the unit it is in: metres, square metres,
degrees, a count or a ratio. The schema opens by saying that the data is always in metres, square
metres and degrees, whatever `units` the plan shows its text in, so `units=ft-in` no longer leaves
an agent guessing what `3.3` is. Before, none of the 1,589 typed output fields had a description.
The result contract page, already a resource (`grid://docs/result-contract`), says the same.

## Design

- `packages/cli/src/mcp/outputFields.ts` holds the words, one table by field name, and
  `describedOutput`, which writes them into a copy of an output schema (the schema it is given is
  never changed). A description the schema gives itself wins over the table.
- `toolDefinition` in `toolkit.ts` applies it, so `grid_help`'s `output_schema` and every full
  definition carry the words. `tools/list` shows no output schema, so its size ceilings in
  `toolList.test.ts` are untouched.
- Same name, same words: where a name means a number in different units in different tools
  (`total`, `value`, `from`), the words say which units it may be in, instead of one unit being
  claimed wrongly. A per-tool override is a later step if it is wanted.
- The root of every output schema says the unit rule (`UNITS_STATEMENT`).
- `__tests__/outputFields.test.ts` fails when any tool answers with a field that has no
  description, a number whose description states no unit, a table entry no tool uses, or when the
  short list carries the words.
- Left alone: the data itself (no `units` field was added to answers; it would change every
  answer), and the input schemas, whose arguments already describe their units.

## Done

- `npx vitest run packages/cli/src/mcp` on the new test and the tool list tests.
- The ownWords, tolerances and contract tests, typecheck, lint, build and scoreboard.
