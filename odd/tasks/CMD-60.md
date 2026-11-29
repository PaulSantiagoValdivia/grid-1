# CMD-60: copy a plan to a new option file

## Outcome

- An agent asked for a second option ("try a version with the study as a bedroom, keep this
  one") starts it in one call: `grid_copy_plan` with `out` writes the plan file, exactly as
  written, to a new file inside the project. Every edit tool can then change the copy by naming
  it as `plan`. Before, the only way was an edit with `out` that changed something, and a second
  edit to change it back.
- A person does the same with `grid copy [<plan.json>] --out option-b.json` (and `grid edit copy`,
  the same verb).
- The plan read is never changed, and nor is its cached reading: the copy is the file's own text.
- The copy is a plan of its own: its change log starts with the copy, so `grid_diff show=history`
  on it says where it came from, and a copy written over an earlier one with `replace` can be
  undone with `grid_undo`. The brief beside the plan is copied beside the copy, unless the copy
  has one, so the option is measured against the same wishes; the start markers, the seen marks,
  the preview and the change log of the plan stay with it.
- Refused, with nothing written: `out` not ending in `.json`, `out` the plan itself, one of
  Grid's own files or a file that holds no plan (CMD-45's rule), a plan already there unless
  `replace` is true, and a plan file Grid can't read.

## Design

- `packages/cli/src/mcp/copyTool.ts`: the tool, hint `write-file`, group `write`, placed in the
  fixed order right after `grid_start_fit_out` (the other tool that starts a new plan file from
  one there). Arguments: `plan`, `out` (required), `name` (the copy's plan name, the only field
  it may change, so an option reads as one in the sheet and the describe), `replace`.
  It reads the plan through `readPlan` (so a file that is not a plan is refused in Grid's words),
  takes the copy's lock, reads the copy's revision, writes the source text (or, with `name`, the
  parsed text with its `name` set), copies the brief, and records the copy in the copy's change
  log (`recordChange`, tool `grid_copy_plan`). It answers the file written, the plan it came
  from, its rooms and floors, the brief copied or not, and the next calls.
- `packages/cli/src/command/edit.ts`: a `copy` verb for the tool; `runEdit` takes the command's
  name so `grid copy` is the same runner with its own help line. `command/main.ts`: the `copy`
  command, which runs it.
- Chosen over making every edit with `out` write even when it changes nothing: the edits'
  "nothing to change" refusals live in `edit/`, outside this change's area, and a copy that says
  it is a copy is clearer in the change log than an edit that changed nothing.
- Docs: `docs/tool-server.md` and `docs/commands.md`; AGENTS.md's tool list and count.

## Done

- `packages/cli/src/mcp/__tests__/copyTool.test.ts`: the copy is byte for byte the plan, the plan
  is unchanged, an edit on the copy leaves the plan alone, `name` renames only the copy, the
  brief is copied, the copy's log names the tool, and each refusal writes nothing.
- `packages/cli/src/command/__tests__/copy.test.ts`: `grid copy --out` writes the copy and
  `--help` shows its usage.
- The tool list tests (order, count, examples), the path test (`everyPath`), the own-words count,
  typecheck, lint, build and the scoreboard, unchanged.
