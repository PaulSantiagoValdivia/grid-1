# 2026-12-01: grid batch reads tool calls from standard input (CMD-98)

## For people

- `grid batch` reads one tool call per line from standard input and writes one answer per line, so a script or a CI job makes hundreds of calls with one start of Grid instead of one start each (CMD-98).

## For agents

- New command `grid batch [--project <folder>] [--tools <groups>]`, no new tool and no new code in the record. A call is `{"tool": "grid_areas", "arguments": {...}, "id": 7}`; its answer is `{"line", "id", "tool", "ok", "text", "data"}`, the tool's own text and structured answer. Calls run in order, one at a time; a refusal or an unreadable line is answered and the batch goes on, and the exit code is 1 when any failed.
