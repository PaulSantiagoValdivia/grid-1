# Walkthrough: walk a plan room by room in 3D, with a minimap (VEW-11)

Source: a request on 2 Dec 2026 to walk through the house at eye height, room by room, in the browser, with the 2D plan in a
corner and a dot that always shows where you stand (reference: a social media video of a 3D tour with a minimap).

Approval: the owner approved doing this in Grid on 2 Dec 2026 ("hagámoslo nosotros ... complementemos esta feature en su
repositorio"). Integration target: `main` of ongrid-arch/grid, through a PR from the fork (the local `gh` account has
read access only). On 2 Dec 2026 the owner set the flow: "trabaja como fork, debes probarlo en bucle hasta que no encuentres fallas,
mejoras etc": the work lives on the fork (`fork` remote, branch `feat/walkthrough`), tested and reviewed in a loop until
a pass finds nothing. Still gated on a separate yes: the issue upstream and the PR to ongrid-arch/grid.

## What exists (origin/main 7bde6942)

- The 3D view is react-three-fiber 8 + three 0.168 (`packages/viewer/src/canvas3d`). `Canvas3D` orbits around the
  building (`BuildingCamera`, `OrbitControls`); its camera is a `CameraRecord`, initial-only.
- A room-by-room walk already exists for the CLI (VEW-9): `packages/cli/src/describe/walk.ts` `planWalk` returns
  `WalkStop`s (room, floor, from/via, stand, heading, facing) at `WALK_EYE_HEIGHT = 1.6`; `walkPictures.ts` turns each
  stop into a camera. It depends on the CLI `Survey`, which the viewer does not import.
- The core camera (`floorplan/src/geometry/camera.ts`): `cameraRecord` (target room or point, bearing, tilt, distance,
  focal length), `cameraPlace` (the room a 3D point stands in), `modelFloorLevels`.
- 2D: `Canvas2D` draws one floor (`floor` prop); SVG units are plan metres with Y flipped (`canvas2d/viewport.ts`).
- Rooms: `roomShapes`, `poleOfInaccessibility` (label point), `openingRooms` (the two rooms of a door), `floorGraph`.
- No first-person controls, no minimap, no tour in the plan schema. Items and furniture are not drawn in 3D at all.

## Rules this plan keeps (AGENTS.md)

- `packages/floorplan` stays pure (no React, Three or DOM): every position, route and heading is computed there.
- The viewer never computes geometry of its own: it draws the stops, camera and marker the core gives it.
- English, TypeScript strict, conventional commits, `changes/VEW-11.md` fragment (never CHANGELOG.md), the feature
  documented in its `docs/` page, a review note in `reviews/VEW-11.md`.
- Checks before the PR: `npm run typecheck`, `npm run lint`, `npm test`, `npm run check:licenses`.

## Assumptions (bounded)

- The tour follows VEW-9's order (doors between rooms, from the entrance). Its pure parts move to the core so the CLI
  and the viewer share one walk; the CLI's output does not change (its tests prove it).
- Walk mode is a new `mode` of `Canvas3D` (`'orbit'` stays the default), so existing hosts see no change.
- First version: the camera glides from stop to stop and the viewer can look around (drag) at each stop. Free walking
  with keys and wall collision is a later task (9), not part of the first PR.
- Out of scope here: furniture and fixtures in 3D (a separate ticket), photoreal rendering.

## Tasks

- [ ] 1. Core: move the pure parts of VEW-9's walk (`planWalk`, `WalkStop`, the door route) into
  `packages/floorplan/src/geometry/walk.ts`; the CLI imports them. Checks: the CLI walk tests pass unchanged; new unit
  tests on a two-room and a two-floor sample.
- [ ] 2. Core: `walkCamera(plan, stop, eyeHeight = 1.6)` returns the `CameraRecord` of a stop, level, 18 mm lens like
  `eyeCamera`. Checks: unit tests (eye height on an upper floor = floor level + 1.6; heading faces the room).
- [ ] 3. Core: `walkMarker(plan, camera)` returns the floor, the room (`cameraPlace`), the plan position and the heading
  the minimap draws. Checks: unit tests, including a camera between two rooms and one on an upper floor.
- [ ] 4. Viewer: `WalkCamera` in `canvas3d`: replaces `BuildingCamera` and the orbit in walk mode, glides between two
  stop cameras, lets the viewer look around with a drag. Checks: pure-module tests of the glide (position and heading
  at t = 0, 0.5, 1).
- [ ] 5. Viewer: `Canvas3D` `mode: 'orbit' | 'walk'`, `stop` / `onStop` props, and a small bar (previous, room name,
  next). Checks: a `*.dom.test.tsx` for the bar; orbit mode unchanged (existing tests pass).
- [ ] 6. Viewer: `Minimap`: `Canvas2D` of the current floor in a corner with a dot and a view cone from `walkMarker`;
  clicking a room goes to its stop; it follows the floor when the walk changes floor. Checks: a `*.dom.test.tsx`
  (marker position for a known stop, click → `onStop`).
- [ ] 7. Docs and release notes: the walk in the viewer's `docs/` page, `changes/VEW-11.md`, `reviews/VEW-11.md`.
  Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run check:licenses` all pass.
- [ ] 8. PR from the fork to `main` (after the owner's yes), CI green on Linux and Windows.
- [ ] 9. Later: free walking with keys, stopped by walls (the core gives the walkable area per floor).

Then in gridhub (its own plan): update `vendor/grid` and offer "Walk through" beside the 3D model on a plan's page.

## Waits on the owner

- The issue on ongrid-arch/grid before the work (CONTRIBUTING.md asks for one for a large change).
- The PR and its merge.
