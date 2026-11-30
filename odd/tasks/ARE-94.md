# ARE-94: measure from rooms to site things and boundary edges

## Outcome

An agent asking `grid_measure what=between` for the distance from each villa to the beach, a
fence, a pool or the plot's south edge gets one clear figure per call, with no point to guess:

- `to` (and `from`) may name any site thing of the plan by its id, from any floor, and the call
  is never refused as an unknown thing when the plan holds that thing.
- `to` (and `from`) may be `edge:south` (or `edge:north-east`, or `edge:2`): an edge of the site's
  boundary, by the way it faces or by its number. When several edges face the same way, the
  answer lists their numbers and asks for one of them, never picks one.
- A plan with no boundary says so, and names the tool that states one.

## Design

- `packages/cli/src/quantities/boundaryEdge.ts` (new): `isEdgeTarget` and `boundaryEdgeThing`,
  which read `edge:<way|number>` against `plotBoundary` and return a measurable `Thing` (the
  edge as a line of two points) with its label (the edge's own name, "the south boundary").
- `quantities/measure.ts`: `Thing.kind` gains `edge`; nothing else changes.
- `mcp/readTools.ts`, what=between only: each of `from` and `to` is resolved by one small
  function that takes an `edge:` target, else a thing as before. Site things and boundary edges
  stand on the ground, so they never fail the same-floor check against a room on an upper floor;
  walls crossed are looked for on the other thing's floor. The argument descriptions and the
  measure's text say that a site thing or a boundary edge may be named.
- No new tool, so `serveTools.ts` is untouched.
- No new number: no tolerance is added.

## Done

- `packages/cli/src/mcp/__tests__/measureSiteTarget.test.ts`: a room to a site thing on another
  floor; a room to `edge:south`, `edge:2` and an edge facing two ways (asks for a number); a site
  thing to an edge; a plan with no boundary; an unknown edge.
- ownWords, tolerances and contract tests; typecheck, lint, build.
