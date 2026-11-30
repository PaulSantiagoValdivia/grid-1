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
  title: 'Link typical floors and unit types, so a change reaches every copy',
  hint: 'change-plan',
  description:
    'Use this when floors or units are copies of one another and a change to one must reach them all: "levels 4 to 33 are the typical office floor", "the core runs through every floor", "the studios are one unit type", "take the studio out of level 12 only". '
    + 'action floors names a typical floor over floors, a range such as l04-l33 or a list such as f1,f3,l10-l12 (rooms: only those rooms of the first floor, a core). action unit names a unit type from placements, each "<id>: <room> <room> ..." with "mirror east-west" or "mirror north-south" for a mirror image. '
    + 'From then on every change tool (grid_move, grid_stretch, grid_change_opening, grid_add_opening, grid_split_room, grid_move_item and the rest) makes its change on each copy where the part stands the same, and its answer says which copies it reached and which it did not. '
    + 'action own keeps parts as their copy\'s own (an override: changes no longer reach them nor come from them), share undoes it; remove takes out rooms, or a unit type\'s placement, with their walls, doors, windows and fixtures, on the floors given only (floors), and the other copies keep theirs; unlink forgets a type and keeps every part. '
    + 'Do not use to copy a floor (rooms text copy, or grid_add_storey). It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    action: { type: 'string', required: true, enum: LINK_ACTIONS, description: 'floors, unit, own, share, remove or unlink.', examples: ['floors', 'unit', 'remove'] },
    id: { type: 'string', id: true, description: 'The type\'s id: made from name for a new type when left out; for own, share, remove (with placement) and unlink, the type named.', examples: ['typical-office', 'studio'] },
    name: { type: 'string', maxLength: 200, description: 'The type\'s name.', examples: ['Typical office floor', 'Studio'] },
    floors: { type: 'string', maxLength: 2000, description: 'Floors in floor order, by id or name: a range (l04-l33), a list (f1,f3,l10-l12) or all. For floors, the typical floor\'s floors, the first the one it is read from; for remove, the floors it is taken out on.', examples: ['l04-l33', 'f1,f3,l10-l12'] },
    rooms: { type: 'array', description: 'For floors, only these rooms of the first floor are typical (a core); for remove, the rooms taken out, by id.', examples: [['core', 'lift']], items: { id: true }, minItems: 1, maxItems: 500 },
    placements: { type: 'array', description: 'For unit: each placement as "<id>: <room> <room> ...", adding "mirror east-west" or "mirror north-south" when it is the first one\'s mirror image.', examples: [['s1: living-s1 bath-s1', 's2: living-s2 bath-s2 mirror east-west']], items: { maxLength: 2000 }, minItems: 1, maxItems: 500 },
    placement: { type: 'string', id: true, description: 'For remove: the placement of unit type id taken out (with floors, its copies on those floors only).', examples: ['s1'] },
    parts: { type: 'array', description: 'For own and share: walls, rooms, doors, windows or fixtures by id; a room takes the walls, doors and windows only it has with it.', examples: [['f12-lobby']], items: { id: true }, minItems: 1, maxItems: 500 },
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
