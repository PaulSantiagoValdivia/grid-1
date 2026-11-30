# 2026-11-30: every output field described, with its unit (CMD-71)

## For people

- The tool server tells an agent what every field of an answer is and what unit a number is in,
  so figures are no longer guessed to be feet when the plan shows feet and inches (CMD-71).

## For agents

- `grid_help` with a tool gives its `output_schema` with a `description` on every field, and on a
  number its unit. The schema's own description says that the data is always in metres, square
  metres and degrees, whatever `units` the plan shows its text in: `ft-in` changes the text only.
  `tools/list` is as before. No new code in the record.
