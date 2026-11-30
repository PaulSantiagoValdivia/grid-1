# 2026-11-29: a page on using Grid from code (CNT-64)

## For people

- A new page, "Using Grid from code" (`docs/from-code.md`), for anyone writing a program that uses
  Grid: a short Python and a short Node program for the tool server, the protocol versions, the
  commands that answer in JSON and their exit codes, what a failure looks like, how to get many
  answers quickly and the licence in brief (CNT-64).

## For agents

- A new resource, `grid://docs/from-code`: read it before writing a program that uses Grid. The
  tool server speaks JSON-RPC, one message a line, on standard input and output. No new code in
  the record, and no tool answers differently.
