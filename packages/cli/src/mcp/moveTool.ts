/**
 * CMD-65: `grid_move` (and `grid edit move`): buildings, flats or rooms moved by an offset or with
 * a side of their walls on a line, through `writeChange` as every change is. The change is
 * `edit/move.ts`.
 */
import { moveParts, type MoveAxis } from '../edit/move'
import { DECIMAL_IN_ARG, listSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

const LIMIT = 100_000

/** One axis of the move from its offset or one of its two sides, refused when both are given. */
function axisOf(args: Record<string, unknown>, by: string, sides: readonly ['west', 'east'] | readonly ['south', 'north']): MoveAxis | undefined {
  const given = [by, ...sides].filter((name) => args[name] !== undefined)
  if (given.length > 1) throw new ToolRefusal(`Give one of ${by}, ${sides[0]} and ${sides[1]}: ${given.join(' and ')} both say where it goes ${by === 'dx' ? 'east and west' : 'north and south'}.`)
  if (given.length === 0) return undefined
  const name = given[0]!
  return name === by ? { by: args[name] as number } : { side: name as 'west', line: args[name] as number }
}

const line = (side: string, axis: 'x' | 'y'): Record<string, unknown> => ({ type: 'number', length: true, description: `Put the ${side} side of the moved walls' outside faces on the line ${axis} = this; in place of d${axis}.`, examples: [axis === 'x' ? 4 : 12.25], minimum: -LIMIT, maximum: LIMIT })

export const moveTool: GridTool = {
  name: 'grid_move',
  title: 'Move buildings, flats or rooms by an offset',
  hint: 'change-plan',
  description:
    'Use this when buildings, flats or rooms move as they are, by a distance or to a line: "move the villas 12.25 m back", "shift flat 3 a metre east", "put the house\'s south wall on the set-back line at y = 6". '
    + 'Give ids (buildings, flats or rooms) and dx and dy (east and north), or a side (west, east, south, north) to put on a line, one per axis. Their walls move with every door and window in them, their rooms and the items, columns, stairs and notes in them; a building moves everything on its floors. Ids stay as they are and nothing else moves. '
    + 'A wall shared with a room left in place is refused by name: add that room. Do not use for a copy (grid_place_building), one item (grid_move_item) or one side of a room (grid_move_room_side). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    ids: { type: 'array', required: true, description: 'What moves: buildings, flats or rooms, by id.', examples: [['villa-1', 'villa-2'], ['flat-3']], items: { id: true }, minItems: 1, maxItems: 500 },
    dx: { type: 'number', length: true, description: 'How far east (west when negative).', examples: [1, -2.5], minimum: -LIMIT, maximum: LIMIT },
    dy: { type: 'number', length: true, description: 'How far north (south when negative).', examples: [-12.25], minimum: -LIMIT, maximum: LIMIT },
    west: line('west', 'x'),
    east: line('east', 'x'),
    south: line('south', 'y'),
    north: line('north', 'y'),
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), moved: listSchema({ type: 'number' }), buildings: listSchema(STRING), flats: listSchema(STRING), rooms: listSchema(STRING) } },
  run(args, context) {
    const x = axisOf(args, 'dx', ['west', 'east'])
    const y = axisOf(args, 'dy', ['south', 'north'])
    if (x === undefined && y === undefined) throw new ToolRefusal('Give how far to move: dx and dy, or a side (west, east, south or north) to put on a line.')
    return writeChange(context, args, (survey) => moveParts(survey, { ids: args['ids'] as string[], ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) }))
  },
}
