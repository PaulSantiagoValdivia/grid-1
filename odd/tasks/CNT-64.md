# CNT-64: a page on using Grid from code

## Outcome

A person or an agent writing a program that uses Grid reads one page and knows how: the tool
server is JSON-RPC, one message a line, on standard input and output; which protocol versions it
speaks; which commands answer in JSON and what their exit codes mean; what a failure looks like
by each way in; how to get many answers quickly; and under what licence they may do it. The page
holds a short Python and a short Node program that run as written. It ships in the package's
`docs/` folder and is a resource of the tool server.

## Design

- `docs/from-code.md`, listed in `packages/cli/src/guide/docPages.ts` as
  `grid://docs/from-code`. The package README's table follows from that list.
- Links to it: the README's documentation table, `docs/tool-server.md` (the resources and the
  protocol versions) and `docs/commands.md` (options and exit codes).
- The two programs use only each language's standard library, so no client library is needed.
  Both take the path of the built `grid.mjs` and a project folder: the package is not published,
  so the page installs nothing from a registry and says so.
- What a program depends on is held by a test, `guide/__tests__/fromCode.e2e.test.ts`: it takes
  the two programs out of the page and runs them against the built command (Python is skipped
  where there is no `python3`), and holds the page's protocol versions, exit codes and list of
  commands with `--json` to the code.
- Throughput: advice, with only figures measured on one named kind of machine while writing the
  page, said as that. No test holds a speed.
- The page repeats no rooms grammar and no result record: it links to their pages.
- No change to what any tool or command answers.

## Done

- The new test fails without the page and passes with it.
- `docResources.test.ts`, `resources.test.ts`, `guide.test.ts`, `ownWords.test.ts`,
  `tolerances.test.ts`, the distribution tests, type check, lint, build and the scoreboard.
- Every statement on the page run against the built command.
