# 2026-11-30: one floor of an existing building stands at its level with no gap note (LVL-34)

## For people

- A plan of one floor on an upper level, such as a survey of a third-floor ward, is read as one
  floor of an existing building. Grid no longer says a level is missing below it.

## For agents

- `plan/level-gap` is no longer raised for a plan with one floor, whatever its level, with or
  without an elevation. A plan of several floors that skips a level is still told, unless each
  floor past the gap states its elevation.
- The guide's floor line shows `elevation <m>`: write a floor above the ground as
  `floor lounge "Lounge" level 1 elevation 6.5`.
- No new code in the record.
