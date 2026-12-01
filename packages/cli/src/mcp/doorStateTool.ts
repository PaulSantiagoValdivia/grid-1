/**
 * The door state tool (ARE-104): `grid_set_door_state` marks doors locked, out of use or exit
 * only, and in use again, so a stair closed for works is closed by its doors and opened by them,
 * never by taking the doors out of the plan. The change is `edit/doorState.ts`, through
 * `writeChange` as every change is; routes, the walk and the way-out check follow the state.
 */
import { DOOR_STATES } from '@ongrid/floorplan/types/floorplan'
import { setDoorState, type DoorStateAsked } from '../edit/doorState'
import { openingArg, PLAN_ARG, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

/** The most doors one call names. */
const DOORS_MAX = 500

export const setDoorStateTool: GridTool = {
  name: 'grid_set_door_state',
  title: 'Mark doors locked, out of use or exit only',
  hint: 'change-plan',
  description:
    'Use this when the person says a door or a doorless opening cannot be used, or only one way: "the north stair is closed for three months", "the plant room door is kept locked", "the side door is exit only", and when it opens again ("the stair is back in use"). '
    + 'It sets the state of the doors named: locked or out-of-use, which nobody passes either way, or exit-only, which a way out takes and a way in or a route between two rooms does not; in-use takes the state off. To close a stair, name its doors on every floor. The doors stay in the plan as they are, so nothing is deleted and nothing has to be put back. '
    + 'grid_measure what=route, the walk (grid_describe length=walk) and grid_check then follow it: the answer says which rooms it leaves with no way out. '
    + 'Do not use to take a door out of the wall or change its size or swing (grid_change_opening), nor for a window. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    doors: { type: 'array', required: true, description: 'The doors or doorless openings to set, by id (grid_describe with for=agent lists them).', examples: [['stair-n-g', 'stair-n-1'], ['door-plant']], items: { id: true }, minItems: 1, maxItems: DOORS_MAX },
    state: { type: 'string', required: true, enum: [...DOOR_STATES, 'in-use'], description: 'locked or out-of-use: nobody passes it. exit-only: only a way out passes it. in-use: takes the state off.', examples: ['out-of-use', 'exit-only', 'in-use'] },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeChange(context, args, (survey) => {
      const doors = (args['doors'] as unknown[]).map((door) => openingArg(survey.plan, door))
      return setDoorState(survey, doors, args['state'] as DoorStateAsked)
    })
  },
}
