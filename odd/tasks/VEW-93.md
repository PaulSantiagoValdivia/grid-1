# VEW-93: a presentation look for exterior 3D stills

## Outcome

An agent asked for a hero shot of a house (a sales picture, a brochure cover) calls
`grid_view kind=3d look=presentation` and gets a still a person can use as it is:

- the walls light, or in the tone their wall type's material names ("White render",
  "Brick"), read through the core's `finishTint`, the way the 3D view already tints finishes;
- the roof in a tint of its own, so it reads as a roof and not as more wall;
- a sky behind the building in place of the flat page, the ground round the plot in a ground
  colour, and no grid;
- a soft shadow of the building on the ground, from the still's own light (or the sun asked
  with `sun`);
- the plot, paving, pools and ponds or lakes the site holds, as the still already draws them,
  with a pool set in paving showing its water instead of being paved over;
- a roofed outdoor space (a porch, a lanai, a carport) standing on posts: its own edges, the
  walls that bound it and no room, drawn as posts at their ends and along them, never a closed box;
- framed to the building, from a lower default eye (a tilt of 15° unless asked) so the sky shows.

Every other still and the app's 3D view look exactly as before.

## Design

- Core (`packages/floorplan/src/geometry/`, pure):
  - `stillShadow.ts`: `groundShadow(plan, toward, elevation)`, the shadow the plan's casters
    (`sunCasters`) throw on the ground for a light from a level direction on the drawing and an
    elevation in degrees, through `casterShadow`; and `softGroundShadow`, a few such shadows from
    light turned a little either way, for the soft edge.
  - `porchPosts.ts`: `withPorchPosts(plan)` returns a new plan (never the loaded one changed) in
    which every roofed outdoor space's own walls (listed by it, bounding no room, not a railing)
    become dividing lines and posts (`columns`) stand at their ends and along them, no farther
    apart than the post spacing; an end on a wall of the building needs no post.
  - `siteScene.ts`: paving is cut round the pools and ponds inside it (a block may carry holes),
    so the water shows; this is a fix for every 3D view.
  - New figures (post size, post spacing, the shadow's spread and strength, the presentation tilt)
    go into the tolerance table and `docs/tolerances.md`.
- Viewer (`packages/viewer/src/`):
  - `still/look3d.ts`: `PRESENTATION_COLORS_3D`, with optional `roof` and `ground` colours added to
    `PlanColors3D` (the app's tokens do not set them, so the app is unchanged).
  - `BuildingScene` takes `presentation`: walls tinted by their type's material, the roof in its
    colour, the ground in the ground colour and the soft shadow drawn as see-through layers on the
    ground (`Shadow3D.tsx`).
  - `still/index.ts`: `look: 'presentation'` turns all of it on, with `withPorchPosts`, the sky
    (`SKY`) behind the building and no ground grid.
- CLI (`packages/cli/src/mcp/readTools.ts`): `grid_view kind=3d` takes `look=presentation`; a plan
  look on a 3d view and `presentation` on another kind are refused by name. The answer says what
  the look did. `docs/tool-server.md` describes it.
- Not touched: the rooms text (`packages/floorplan/src/rooms`), the plan schema's conventions.
  No new convention in `types/floorplan.ts`.

## Done

- `packages/floorplan/src/geometry/__tests__`: posts stand where a roofed porch's open and walled
  edges are and not at the building's wall; the plan given is not changed; the ground shadow lies
  away from the light; paving round a pool has a hole over it.
- `packages/viewer/src/still/__tests__`: a presentation still has sky at the top, a darker patch
  on the ground beside the building on the side away from the light, a roof pixel in the roof's
  tint, and a still without the look is the same as before.
- `packages/cli/src/mcp/__tests__`: `look=presentation` draws, and is refused for a plan.
- typecheck, lint, tolerance table test, the touched folders plus mcp, command and sheet, the
  scoreboard, the build under the bundle cap.
