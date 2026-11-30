# 2026-11-30: the tool server over streamable HTTP, with written files as links (CMD-68)

## For people

- `grid mcp --http` serves Grid's tool server over MCP's streamable HTTP at
  `http://127.0.0.1:4179/mcp` (`--port` for another port), so one process can serve many people:
  with `--projects <folder>` each session works on its own project folder inside it, named as
  `?project=<folder>`. It listens on this computer only unless `--host` and `--open-to-network`
  say otherwise, refuses requests addressed to another name or sent from another site's page,
  and over stdio nothing changes (CMD-68).

## For agents

- Over HTTP, `grid_export` and `grid_sheet` answers end with a `resource_link` block for each
  file written (`uri`, `name` as the path in the project, `mimeType`): a plain GET of the `uri`
  fetches the file, and `resources/read` on it in the same session gives it as `blob`. The link
  serves only that file, while its session lasts. Over stdio there are no links and the answers
  are as before. A session is started by `initialize` (`Mcp-Session-Id`); a 2026-07-28 request
  with no session is served on its own. No new code in the record.
