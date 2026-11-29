# 2026-11-29: every refusal as a record a program reads (MSG-40)

## For people

- A program that drives Grid reads why a call was refused without parsing the sentence: every
  refusal of the tool server carries a record beside its text, and `grid <command> --json` prints
  it on standard output when the command is refused, where it printed nothing before (MSG-40).

## For agents

- Every tool result marked `isError` carries `structuredContent.error`: `{ code, message, line,
  ids, fix, retryable }`. `code` is always there: a refusal's own (`rooms/syntax`,
  `drawing/not-read`) is kept, and one that had none gets the code of its kind (`call/arguments`,
  `call/not-in-plan`, `call/plan-not-read`, `call/revision`, `call/busy`, `edit/refused` and the
  others in "Refusals" of the contract). `message` is the text block word for word; `line` the
  rooms text line from 1, or null; `ids` the parts the message names; `fix` what to do;
  `retryable` true only for a plan another change held. A `grid` command run with `--json`
  prints `{ "error": ... }` on standard output on a refusal, beside its `grid: ` line on standard
  error and its exit code. No refusal's wording changed. No new code in the record.
