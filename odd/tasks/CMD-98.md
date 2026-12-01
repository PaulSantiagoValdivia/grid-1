# CMD-98: grid batch reads tool calls from standard input

## Outcome

A shell script or a CI job can make many tool calls with one process start. `grid batch` reads
one JSON object per line from standard input, runs each as the tool server would, and writes one
JSON line of answer per call, in order. Starting the command costs about 3.6 s for each call
today; one process for 500 calls took 66 s. The tool server's handshake is not needed.

## Design

- `packages/cli/src/command/batch.ts` holds the whole command: `BATCH_OPTIONS` (`--project`,
  `--tools`, as `grid serve`) and `runBatch`. `main.ts` only lists it and calls it.
- A line is `{"tool": "grid_check", "arguments": {...}, "id": ...}`. `arguments` and `id` are
  optional; `id` comes back as written. Blank lines are skipped.
- Each call goes through `handleLine` as a `tools/call` request over the same `projectTools`, so
  every answer, refusal, revision line and budget is the one the tool server gives. Nothing is
  kept between lines except the files, so an earlier line's change is seen by the next.
- An answer line: `{"line", "id"?, "tool", "ok", "text", "data"?}`; `data` is the tool's
  structured answer. Pictures are not carried: `images` counts them. A line that is not a call
  answers `{"line", "ok": false, "error"}` and the batch goes on.
- Exit 0 when every call worked, 1 when any call was refused or a line was unreadable.
- `CommandIo` gets an optional `stdin`; `bin.ts` passes the process's. Calls run one at a time,
  in order, and an answer is written before the next line is run.

## Done

- `command/__tests__/batch.test.ts`: answers in order, id echoed, a change seen by the next
  line, a bad line and a refused tool do not stop the batch and set exit 1, usage refusals.
- typecheck, lint, ownWords, tolerances and contract tests, build, scoreboard.
