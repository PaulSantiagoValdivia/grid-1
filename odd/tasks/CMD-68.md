# CMD-68: the tool server over streamable HTTP, and written files as links

## Outcome

An app that serves many people runs one Grid tool server, not one process per person, and a
client on the other end of a connection can fetch the files Grid writes for it:

- `grid mcp --http` (and `grid serve --http`) serves MCP's streamable HTTP transport at
  `http://127.0.0.1:<port>/mcp`, with the same tools, resources, refusals and protocol eras as
  over standard input and output. Without `--http` nothing changes.
- With `--projects <folder>`, each session (or, with no session, each call) names its project
  as `?project=<name>` on the endpoint's address: a folder inside that folder, which it can
  never leave. Without it the server has the one project folder, as today.
- `grid_export` and `grid_sheet` answers over HTTP carry a `resource_link` for each file they
  wrote, an address on the same server that serves that file, and only to whoever holds the
  link; `resources/read` on the link gives the file too.
- It listens on 127.0.0.1 only unless told otherwise with an explicit flag, refuses a request
  whose Host or Origin is not its own (a page that renamed itself to point here is refused), and
  refuses a body larger than the stdio line limit.

## Design

- `packages/cli/src/mcp/http.ts` (new): `startHttpToolServer(options)` on Node's own `http`
  module, no new dependency. One endpoint, `/mcp`:
  - `POST` takes one JSON-RPC message (`application/json`, at most `LINE_MAX_BYTES`), passes it
    to the same `handleLine` stdio uses and answers `application/json`; a notification or a
    reply gets `202` and no body. A batch is refused as stdio refuses it.
  - `initialize` starts a session: a random `Mcp-Session-Id` that later requests send back; the
    session keeps its project and the files it wrote. A request with an unknown session id gets
    `404`, as the transport asks, so the client starts again. `DELETE` ends a session. A request
    with no session id is served on its own (the 2026-07-28 era, which has no handshake, and
    older clients that send none): its project comes from its own address.
  - `GET /mcp` is `405`: the server sends nothing unasked. Progress notes are not sent over HTTP
    yet (left for later: an event stream answer).
  - Calls are run one at a time across the server, in the order they come, because some state
    of the tool server is held per process (the plan's words, the cache); one queue keeps two
    sessions from seeing each other's.
  - Sessions are held to `HTTP_SESSIONS_MAX`; a new one past it drops the one used longest ago.
- Security, each tested:
  - `--host` defaults to `127.0.0.1`; any address that is not a loopback one is refused unless
    `--open-to-network` is given too, and `docs/tool-server.md` says what that exposes (every
    project under the folder to anyone who can reach the port; no sign-in, no encryption).
  - Host must be the address and port the server listens on (`127.0.0.1`, `localhost`, `[::1]`
    for loopback): else `421`. An Origin, when sent, must be `http://` that same host: else `403`.
  - The project named is checked by `projectFiles.ts`'s own resolver against the projects folder
    (`Project.resolve`, which refuses a path that leads outside, through `..` or a link) and must
    be a folder below it, never the projects folder itself; then it is opened with `openProject`.
  - A file link is `/files/<token>`, a random token made when the session's tool wrote the file
    (read from the answer's `written` paths), kept with that session's project and the path, and
    read back through `Project.readBytes`, so a link serves that one file and nothing else.
    Tokens are dropped with their session; files written by a call with no session are held
    under the same bound.
- `protocol.ts`: `ServerResource.read` may give `blob` (base64) in place of `text`, for a
  written file read with `resources/read`; `ToolAnswer.links` becomes `resource_link` blocks
  after the rest. Neither is ever set over stdio, so stdio answers stay byte for byte the same.
- `serveTools.ts`: `projectTools` takes an optional `wrote` callback; the export and sheet tools'
  answers get `links` from it. Only the HTTP server passes one.
- `command/main.ts`: the options `--http`, `--port`, `--host`, `--open-to-network`,
  `--projects` on `serve` and `mcp`; each refused by name where it means nothing (without
  `--http`, or `--projects` with `--project`).
- Decisions: the project is named in the address, not a header or an argument on every tool,
  because every MCP client takes an address and none of the tools change; the projects folder's
  sub-folders must exist (the app makes them), so a typo never makes a folder; answers are JSON,
  never an event stream, in this first slice; file links only over HTTP, so stdio is unchanged.

## Done

- `packages/cli/src/mcp/__tests__/http.test.ts`, every server on an ephemeral port and closed
  after: initialize gives a session and tools/list and a call answer through it; a stateless
  2026-07-28 call answers; Host and Origin of another site refused; a body too large refused;
  not JSON refused; GET refused; an unknown session `404`; DELETE ends one; two sessions on two
  projects of one projects folder each read their own plan; `..`, an absolute path, a link out
  and the projects folder itself refused as a project; a session that names another project
  refused; an export's link fetches the file and `resources/read` reads it, another token is
  `404`, and a file the session did not write has no link.
- A non-loopback host refused without `--open-to-network` (the option check, in-process).
- The stdio tests (`protocol`, `eras`, `serve`) pass unchanged.
- `ownWords`, `tolerances`, typecheck, lint, build and the scoreboard (not written).
