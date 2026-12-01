/**
 * `grid_change_rooms` (CMD-91): one change over many rooms, picked by id or as `grid_find` picks
 * them: knocked into one, each split, a side of each moved, each given a use or a name, and
 * numbered in turn. The change is `edit/batch.ts`, written through `writeCorrectable` as every
 * room edit is, so it is written once, checked once and undone once.
 */
import { NAME_MAX } from '../command/planText'
import { BATCH_ORDERS, changeRooms, type BatchOrder } from '../edit/batch'
import { DIRECTIONS, type Direction } from '../edit/edits'
import type { UseOrNone } from '../edit/rename'
import { FLOOR_ARG, floorArg, listSchema, objectSchema, PLAN_ARG, STRING, DECIMAL_IN_ARG, ToolRefusal, type GridTool } from './toolkit'
import { WHERE_ARG } from './readTools'
import { CORRECTION_ARG, EDIT_OUTPUT, OUT_ARG, writeCorrectable } from './writeTools'

export const CHANGE_ROOMS_TOOL_NAME = 'grid_change_rooms'

/** The most rooms one call names by id. */
const ROOMS_MAX = 500

export const changeRoomsTool: GridTool = {
  name: CHANGE_ROOMS_TOOL_NAME,
  title: 'Change many rooms in one call',
  hint: 'change-plan',
  description:
    'Use this when the person asks for the same change to several rooms: "make the twelve 3 x 3 booths 4 m deep", "every store on level 2 becomes a plant room", "number the offices 101 on, west to east", "knock booths B1 to B3 into one", "split each bedroom for an en-suite". '
    + 'Pick the rooms by id in rooms (in the order named), or as grid_find picks them (floor, where: "use = storage", "area < 9"), or both. Then, in one change: merge knocks them all into the first; split_side and split_size split each, the new room taking that side; side and by move that side of each (a wall a row of rooms shares moves once); use and name give each a new use and name (# in the name is its place in the order, from 1); number_from numbers them in turn (101, 102 ... or G.01, G.02 ...), number_step apart. order sets the order: as named or found, or west-east, east-west, south-north or north-south by their middles, floor by floor. '
    + 'It is written once and undone once (grid_undo); a room that cannot take the change refuses the whole call, named, with nothing written. Facts of the person\'s own (a type, a department) are set over many rooms by grid_set_facts. Do not use for one room (grid_merge_rooms, grid_split_room, grid_move_room_side, grid_rename_room), or for doors and windows (grid_change_opening takes a list). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    rooms: { type: 'array', description: 'The rooms, by id, in the order to change and number them. With floor or where, only those of them that are picked.', examples: [['b1', 'b2', 'b3']], items: { id: true }, minItems: 1, maxItems: ROOMS_MAX },
    floor: { ...FLOOR_ARG, description: 'Pick the rooms on this floor: an id, a name or a level.' },
    where: WHERE_ARG,
    order: { type: 'string', enum: BATCH_ORDERS, description: 'The order the rooms are taken in, for numbers, # in a name and a merge: found (as named, or the plan\'s order), or across the plan by their middles. found when left out.', examples: ['west-east'] },
    merge: { type: 'boolean', description: 'true knocks every room picked into the first, which keeps its id, name and use unless use or name say otherwise.', examples: [true] },
    split_side: { type: 'string', enum: DIRECTIONS, description: 'Split each room: the side the new room takes. With split_size.', examples: ['east'] },
    split_size: { type: 'number', length: true, description: 'With split_side: the new room\'s inside size across from that side, in metres.', examples: [1.6], minimum: 0.3, maximum: 100 },
    split_name: { type: 'string', maxLength: NAME_MAX, description: 'With split_side: each new room\'s name (# is the room\'s place in the order). The room\'s name and 2 when left out.', examples: ['En-suite #'] },
    split_use: { type: 'string', use: true, description: 'With split_side: each new room\'s use.', examples: ['bathroom'] },
    side: { type: 'string', maxLength: 200, description: 'Move a side of each room: north (the top of the drawing), east, south, west, ne, nw, se or sw, as rooms text names a side. With by.', examples: ['north'] },
    by: { type: 'number', length: true, description: 'With side: metres to move it, out (the room grows) or negative, in.', examples: [1, -0.5], minimum: -50, maximum: 50 },
    use: { type: 'string', use: true, description: 'Each room\'s new use, or none.', examples: ['plant', 'office'] },
    name: { type: 'string', maxLength: NAME_MAX, description: 'Each room\'s new name; # is its place in the order, from 1.', examples: ['Booth #', 'Store'] },
    number_from: { type: 'string', maxLength: NAME_MAX, description: 'The first room\'s number; the next rooms\' count up in its last digits, as wide as written (G.01, G.02).', examples: ['101', 'G.01'] },
    number_step: { type: 'number', description: 'How far apart the numbers are. 1 when left out.', examples: [1, 2], minimum: 1, maximum: 1000 },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), rooms: listSchema(STRING), numbers: listSchema(objectSchema({ room: STRING, number: STRING })) } },
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      const splitSide = args['split_side'] as Direction | undefined
      const splitSize = args['split_size'] as number | undefined
      return changeRooms(survey, {
        ...(args['rooms'] === undefined ? {} : { ids: args['rooms'] as string[] }),
        ...(floor === undefined ? {} : { floor }),
        ...(args['where'] === undefined ? {} : { where: args['where'] as string[] }),
        ...(args['order'] === undefined ? {} : { order: args['order'] as BatchOrder }),
        ...(args['merge'] === true ? { merge: true } : {}),
        ...(splitSide === undefined && splitSize === undefined
          ? {}
          : {
              split: {
                side: splitSide ?? refuseHalf('split_side'),
                size: splitSize ?? refuseHalf('split_size'),
                ...(args['split_name'] === undefined ? {} : { name: (args['split_name'] as string).normalize('NFC') }),
                ...(args['split_use'] === undefined ? {} : { use: args['split_use'] as string }),
              },
            }),
        ...(args['side'] === undefined ? {} : { side: args['side'] as string }),
        ...(args['by'] === undefined ? {} : { by: args['by'] as number }),
        ...(args['use'] === undefined ? {} : { use: args['use'] as UseOrNone }),
        ...(args['name'] === undefined ? {} : { name: (args['name'] as string).normalize('NFC') }),
        ...(args['number_from'] === undefined ? {} : { numberFrom: args['number_from'] as string }),
        ...(args['number_step'] === undefined ? {} : { numberStep: Math.floor(args['number_step'] as number) }),
      })
    })
  },
}

function refuseHalf(missing: string): never {
  throw new ToolRefusal(`Pass split_side and split_size together: ${missing} is missing.`)
}
