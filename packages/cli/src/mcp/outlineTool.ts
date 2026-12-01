/**
 * ARE-92: `grid_shape_outline`: the outlines of massing floors moved, turned and resized on every
 * floor of a building at once, through `writeChange` as every change is. The change is
 * `edit/outline.ts`. It comes after `grid_move`, which moves a building with walls.
 */
import { shapeOutlines } from '../edit/outline'
import { DECIMAL_IN_ARG, listSchema, PLAN_ARG, STRING, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

const LIMIT = 100_000

export const shapeOutlineTool: GridTool = {
  name: 'grid_shape_outline',
  title: 'Move, turn or resize massing outlines on every floor',
  hint: 'change-plan',
  description:
    'Use this when a building is still massing (floors with an outline and no walls) and its footprint moves, turns or changes size: "shift block C 4 m east", "turn the tower 15 degrees", "make the slab block 42 by 30", "the whole massing 10% smaller". '
    + 'Give ids (buildings or floors; every floor with an outline when left out) and any of scale, or width and depth; turn; dx and dy. They are made in that order about one centre, the middle of the box round every outline named, so stacked floors stay stacked. '
    + 'Do not use for a building with walls (grid_move moves it whole) or to add floors (grid_add_storey). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    ids: { type: 'array', description: 'Buildings or floors whose outlines change, by id. Every floor with an outline when left out.', examples: [['block-c'], ['l0', 'l1']], items: { id: true }, minItems: 1, maxItems: 500 },
    dx: { type: 'number', length: true, description: 'How far east (west when negative).', examples: [4], minimum: -LIMIT, maximum: LIMIT },
    dy: { type: 'number', length: true, description: 'How far north (south when negative).', examples: [-2.5], minimum: -LIMIT, maximum: LIMIT },
    turn: { type: 'number', minimum: -360, maximum: 360, description: 'Degrees counter-clockwise about the centre.', examples: [15, -90] },
    scale: { type: 'number', minimum: 0.01, maximum: 100, description: 'One factor both ways: 0.9 for a tenth smaller.', examples: [0.9] },
    width: { type: 'number', length: true, minimum: 0.1, maximum: LIMIT, description: 'The east-west size of the box round the outlines, before any turn.', examples: [42] },
    depth: { type: 'number', length: true, minimum: 0.1, maximum: LIMIT, description: 'The north-south size of the box round the outlines, before any turn.', examples: [30] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), floors: listSchema(STRING), centre: listSchema({ type: 'number' }) } },
  run(args, context) {
    const number = (name: string): Record<string, number> => (args[name] === undefined ? {} : { [name]: args[name] as number })
    return writeChange(context, args, (survey) =>
      shapeOutlines(survey, { ids: (args['ids'] as string[] | undefined) ?? [], ...number('dx'), ...number('dy'), ...number('turn'), ...number('scale'), ...number('width'), ...number('depth') }),
    )
  },
}
