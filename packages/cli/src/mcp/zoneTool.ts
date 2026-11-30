/**
 * CMD-75: `grid_mark_zone` marks a zone inside one open room (a lounge's bar, dining and window
 * seats), by an outline or a strip along one of its sides, through `writeChange` as every change
 * is. The change is `edit/zones.ts`; the zone is CNT-8's, which the areas, the counts, the seats,
 * the drawing and the sheet already read.
 */
import { NAME_MAX } from '../command/planText'
import { DIRECTIONS, type Direction } from '../edit/edits'
import { markZone, removeZone, type ZonePlace } from '../edit/zones'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { pointArg } from './annotateTool'
import { BOOLEAN, DECIMAL_IN_ARG, listSchema, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, roomArg, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

/** The most corners one outline takes, and the longest corner text. */
const CORNERS_MAX = 500
const CORNER_MAX = 60

/** Where the call puts the zone: one outline, or one side with its depth or its share. */
function placeOf(args: Record<string, unknown>): ZonePlace {
  const outline = args['outline'] as string[] | undefined
  const side = args['side'] as Direction | undefined
  const [depth, share] = [args['depth'] as number | undefined, args['share'] as number | undefined]
  if (outline !== undefined && (side !== undefined || depth !== undefined || share !== undefined)) throw new ToolRefusal('Give the zone an outline, or a side with its depth or share, not both.')
  if (outline !== undefined) return { outline: outline.map((corner) => pointArg('outline', corner)) }
  if (side === undefined) throw new ToolRefusal('Say where the zone is: outline (its corners), or side with depth or share (a strip along that side of the room).')
  if ((depth === undefined) === (share === undefined)) throw new ToolRefusal('With side, give one of depth (metres from that side\'s inside face) and share (the part of the room\'s floor, 0.25 for a quarter).')
  return depth !== undefined ? { side, depth } : { side, share: share! }
}

export const markZoneTool: GridTool = {
  name: 'grid_mark_zone',
  title: 'Mark a zone inside one open room',
  hint: 'change-plan',
  description:
    'Use this when one open room holds several parts the person names, to be measured and counted on their own: "the lounge has a bar, a dining area and window seats", "mark the quiet zone in the open office", "the north quarter of the hall is the waiting area". '
    + 'It marks a zone in room with its name and use, no wall drawn: by outline, its corners in plan metres anywhere in the room, or a strip along side, by depth from that side\'s inside face or by share of the room\'s floor (0.25 a quarter). The room keeps its area; the zone is in no total, and grid_areas, grid_measure what=seats, grid_count, the drawing and the sheet read it as a zone. '
    + 'The answer gives its area, its share of the room and the seats, desks and items standing in it. zone names an existing zone of the room to draw it anew; remove takes that zone out. '
    + 'An outline leaving the room or overlapping another zone is refused. Do not use to divide a room with a wall (grid_split_room) or to keep two merged rooms as zones (grid_merge_rooms zones=true). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room the zone is in.', examples: ['lounge'] },
    zone: { type: 'string', id: true, description: 'The zone\'s id: a new one, or a zone of the room to draw anew. Made from its name when left out.', examples: ['bar'] },
    name: { type: 'string', maxLength: NAME_MAX, description: 'Its name; needed for a new zone.', examples: ['Bar', 'Window seats'] },
    use: { type: 'string', use: true, description: 'Its use; its room\'s is read when left out. A word that plainly means one of Grid\'s uses, in the person\'s language, is read as that use.', examples: ['dining', 'office'] },
    outline: { type: 'array', items: { maxLength: CORNER_MAX }, minItems: 3, maxItems: CORNERS_MAX, description: 'Its corners in order round it, each "x,y" in plan metres, inside the room.', examples: [['10,8', '16,8', '16,12', '10,12']] },
    side: { type: 'string', enum: DIRECTIONS, description: 'In place of outline: the side of the room the zone is a strip along.', examples: ['north'] },
    depth: { type: 'number', length: true, description: 'With side: how deep the strip is, from that side\'s inside face.', examples: [4.5], minimum: 0.01, maximum: 10_000 },
    share: { type: 'number', description: 'With side: the part of the room\'s floor the strip takes, more than 0 and less than 1.', examples: [0.25], minimum: 0, maximum: 1 },
    remove: { type: 'boolean', description: 'true to take out the zone named by zone, with the dividing lines only it lists.', examples: [true] },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      zone: objectSchema(
        { id: STRING, room: STRING, name: STRING, use: NULLABLE_STRING, area: NULLABLE_NUMBER, share: NULLABLE_NUMBER, lines: listSchema(STRING), items: listSchema(STRING), seats: NUMBER, desks: NUMBER, covers: NUMBER, removed: BOOLEAN },
        ['id', 'room', 'lines'],
      ),
    },
  },
  run(args, context) {
    return writeChange(context, args, (survey) => {
      const room = roomArg(survey.plan, args['room'])
      if (args['remove'] === true) {
        const given = ['name', 'use', 'outline', 'side', 'depth', 'share'].filter((name) => args[name] !== undefined)
        if (given.length > 0) throw new ToolRefusal(`remove takes out the zone named by zone; leave out ${given.join(', ')}.`)
        if (args['zone'] === undefined) throw new ToolRefusal('With remove, name the zone to take out with zone.')
        return removeZone(survey, room, roomArg(survey.plan, args['zone'], 'zone'))
      }
      return markZone(survey, room, {
        ...(args['zone'] === undefined ? {} : { id: args['zone'] as string }),
        ...(args['name'] === undefined ? {} : { name: args['name'] as string }),
        ...(args['use'] === undefined ? {} : { use: args['use'] as RoomUse }),
        place: placeOf(args),
      })
    })
  },
}
