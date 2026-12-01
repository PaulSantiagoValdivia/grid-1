# VEW-96: point at parts in the preview and hand them to the agent

## Outcome

- In the preview, in 2D and in 3D, in an MCP App host and in `grid preview`, a click selects a
  wall, room, door, window, opening or fixture, and a shift-click adds it to the selection or takes
  it out again. A click on nothing clears it.
- The selection reaches the agent on its next turn (the page tells the host) and `grid_preview`
  with no argument but `plan` returns it: `selection`, every selected part with its id, kind,
  name and floor, in the order it was picked. `selected` stays the last one picked.
- Selecting never changes the plan. The selection lives in the preview record beside the plan.

## Design

- `preview/record.ts`: the record gains `selection` (a list of `PreviewSelection`, at most
  `HIGHLIGHT_MAX`). A record from before it, with only `selected`, is read as a selection of one.
  `selected` is always the last of `selection`, so what read it before still reads it.
- `mcp/previewTools.ts`: `grid_preview_sync` takes `add` (true: the click toggles the part in the
  selection instead of replacing it) beside `select` and `pick`. `grid_preview` answers
  `selection` and says each part in words. A part the plan no longer has is left out of the data
  and counted in the words.
- `viewer/src/page/previewPage.ts`: shift-click sends `add`, the drawing marks every selected part,
  the status line counts them, and the host is told all of them in one sentence.
- Decision: a list beside `selected`, not a change of `selected`, so nothing that reads the old
  field breaks. No new tolerance and no new message code.

## Done

- Tests in `packages/cli/src/mcp/__tests__/preview.test.ts` and the record's tests: a click
  replaces, an add click adds and toggles, a clear empties, an old record reads as one part, a
  removed part drops out of the answer, the plan file is untouched.
- Page test for shift-click if the page tests allow it.
- typecheck, lint, build, and the tests of the folders changed.
