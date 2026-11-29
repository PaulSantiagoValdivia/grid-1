# 2026-11-29: a plan copied to a new option file (CMD-60)

## For people

- `grid copy --out option-b.json` copies the plan, as written, to a new file to start another
  option from it, and leaves the plan as it is; `grid edit <verb> option-b.json` then changes the
  copy. `--name` gives the copy a plan name of its own, and the brief beside the plan goes with
  it. `grid edit copy` does the same (CMD-60).

## For agents

- New tool `grid_copy_plan` (`plan`, `out`, `name`, `replace`), after `grid_start_fit_out`, in the
  `write` group: 71 tools. It writes the plan file's own bytes to `out` (with `name`, the parsed
  file with its `name` set and nothing else changed), copies `<plan>.brief.json` beside the copy
  unless the copy has one, and records the copy in the copy's change log (tool `grid_copy_plan`),
  so `grid_undo` on the copy takes back a copy written over it. Answers `written`, `from`,
  `name`, `rooms`, `floors` and `brief` (the brief copied, or null).
- Refused with nothing written: `out` not ending in `.json`, `out` the plan itself, one of Grid's
  own files or a file there that holds no plan, a plan already at `out` without `replace`, and a
  plan Grid can't read.
- No new code in the result record.
