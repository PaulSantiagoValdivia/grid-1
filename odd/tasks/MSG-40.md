# MSG-40: every refusal as a record a program can read

## Outcome

A program that drives Grid, through the tool server or the `grid` command, reads why a call was
refused without parsing a sentence:

- Every refusal of the tool server (a result with `isError: true`) carries, beside its one line
  of text, `structuredContent.error`: `{ code, message, line, ids, fix, retryable }`.
- Every refusal of a `grid` command run with `--json` prints the same record on standard output,
  as `{ "error": { ... } }`, besides its `grid: ` line on standard error and its exit code. Before,
  `--json` printed nothing on a refusal.
- `code` is always there. A refusal that already had a code (rooms text, a drawing read in, a
  scan) keeps it; one that had none gets the code of its kind: a call's arguments, a change that
  can't be made, a plan that can't be read, a revision that moved, a path outside the project,
  and so on.
- `message` is the refusal's text, the same words as before. `line` is the rooms text line, from
  1, when the refusal is about one, else null. `ids` are the plan's parts the message names.
  `fix` is what to do: the message's own instruction when it gives one, else its code's.
  `retryable` says whether the same call sent again unchanged may succeed (a plan busy with
  another change), never a guess that a changed call would.

## Design

- `packages/cli/src/refusal/record.ts` (new): `refusalRecord(error, message)` makes the record
  from the error the choke point caught. The code comes from the error itself (a `code` field,
  as `RoomsRefused` has), else from the error it wraps (`cause`), else from its class, through
  one table of the refusal codes, `REFUSAL_CODES`, each with its fix key and whether it is
  retryable. `line` comes from the first rooms problem's line. `ids` are the quoted ids that
  follow a part's word in the message (`Room "k1"`, `wall "w3"`): a refusal names parts so.
- The refusal codes are not result lines, so they are not in the rules catalogue or the
  record's code table (like `rooms/syntax` and `drawing/not-read` before them): they are a
  vocabulary of their own, under `call/` and `edit/`, listed in `docs/result-contract.md`'s
  "Refusals" section. Their fix sentences are Grid's words, in `messages/en.ts`
  (`refusal.<code>.fix`).
- Choke points only, not the 388 places that refuse: `serveTools.ts`'s catch (where a refusal
  becomes `isError`), `protocol.ts` (`toolResult` keeps the data of an error answer, and the
  crash path gets `call/internal`), and `runGrid`'s catch in `command/main.ts` for `--json`.
  The few places that turn a coded refusal into a `ToolRefusal` (rooms text, edits, plan
  reads) pass the original as `cause`, so its code is not lost.
- No refusal's wording changes. The text block of an error result is the same, so output
  sizes and the sentence counts hold.
- `retryable` is true only for a plan held by another change (`PlanBusy`); every other refusal
  needs a different call, a changed plan or something installed.

## Done

- `packages/cli/src/refusal/__tests__/record.test.ts`: codes by kind, a kept code, the cause's
  code, line, ids, fix and retryable.
- `packages/cli/src/mcp/__tests__/` (contract): an argument refusal, a plan that is not there, a
  rooms text refusal with its line and an edit refusal each carry `structuredContent.error`.
- `packages/cli/src/command/__tests__/`: `grid check missing.json --json` prints the record on
  standard output, exit 1; a usage error with `--json` prints `call/usage`, exit 2.
- ownWords, tolerances and contract tests; typecheck, lint, build and the scoreboard.
