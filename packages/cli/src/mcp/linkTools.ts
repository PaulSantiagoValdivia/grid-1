/**
 * LVL-37: `grid_link`: a typical floor named over a range of floors (or only its core), a unit
 * type named from its placements, parts kept as a copy's own or shared again, a unit taken out of
 * some copied floors, and a type forgotten. Through `writeChange` as every change is; the change
 * is `edit/linkTypes.ts`. Once linked, every change tool makes its change on each copy
 * (`edit/linked.ts`).
 */
import { LINK_ACTIONS, linkTypes, type LinkAction } from '../edit/linkTypes'
import { PLAN_ARG, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const linkTool: GridTool = {
  name: 'grid_link',
  title: 'Link typical floors and units',
  hint: 'change-plan',
  description:
    'Use this when floors or units are copies and one change must reach all: "levels 4 to 33 are typical", "the studios are one type". '
    + 'action floors names a typical floor over floors, a range such as l04-l33 or a list such as f1,f3,l10-l12 (rooms: only those rooms of the first floor, a core running through them). action unit names a unit type from placements, each "<id>: <room> <room> ..." with "mirror east-west" or "mirror north-south" for a mirror image. '
    + 'From then on every change tool (grid_move, grid_stretch, grid_change_opening, grid_add_opening, grid_split_room, grid_move_item and the rest) makes its change on each copy where the part stands the same, and its answer says which copies it reached and which it did not. '
    + 'action remove takes "no studio on level 12". action own keeps parts as their copy\'s own (an override: changes no longer reach them nor come from them), share undoes it; remove takes out rooms, or a unit type\'s placement, with their walls, doors and fixtures, on the floors given only, and the other copies keep theirs; unlink forgets a type and keeps every part. '
    + 'Do not use to copy a floor (rooms text copy, or grid_add_storey). It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    action: { type: 'string', required: true, enum: LINK_ACTIONS, description: 'What to do.', examples: ['floors'] },
    id: { type: 'string', id: true, description: 'The type. For a new one, made from name when left out.', examples: ['studio'] },
    name: { type: 'string', maxLength: 200, description: 'The type\'s name.', examples: ['Studio'] },
    floors: { type: 'string', maxLength: 2000, description: 'Floors: l04-l33, f1,f3 or all. By id or name; for floors the first is the one read from, for remove where it is taken out.', examples: ['l04-l33'] },
    rooms: { type: 'array', description: 'Rooms. For floors, the core\'s; for remove, those taken out.', examples: [['core']], items: { id: true }, minItems: 1, maxItems: 500 },
    placements: { type: 'array', description: 'For unit: "<id>: <room> ...". Add "mirror east-west" or "mirror north-south" after a mirror image\'s rooms.', examples: [['s1: living-s1 bath-s1', 's2: living-s2 bath-s2 mirror east-west']], items: { maxLength: 2000 }, minItems: 1, maxItems: 500 },
    placement: { type: 'string', id: true, description: 'For remove: a placement of type id.', examples: ['s1'] },
    parts: { type: 'array', description: 'Parts. For own and share, by id; a room takes the walls and openings only it has.', examples: [['f12-lobby']], items: { id: true }, minItems: 1, maxItems: 500 },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeChange(context, args, (survey) =>
      linkTypes(survey, {
        action: args['action'] as LinkAction,
        ...(args['id'] !== undefined && { id: args['id'] as string }),
        ...(args['name'] !== undefined && { name: args['name'] as string }),
        ...(args['floors'] !== undefined && { floors: args['floors'] as string }),
        ...(args['rooms'] !== undefined && { rooms: args['rooms'] as string[] }),
        ...(args['placements'] !== undefined && { placements: args['placements'] as string[] }),
        ...(args['placement'] !== undefined && { placement: args['placement'] as string }),
        ...(args['parts'] !== undefined && { parts: args['parts'] as string[] }),
      }))
  },
}
