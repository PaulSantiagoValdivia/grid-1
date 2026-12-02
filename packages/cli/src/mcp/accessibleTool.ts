/**
 * `grid_mark_accessible` (WRT-107): the rooms and routes that need to be accessible, marked in the
 * plan's own `accessible` (C14) or taken off: rooms by id and one route from the call's own
 * arguments, or many as rooms text's accessible lines (`lines`), read by rooms text's own reading
 * (`rooms/accessible.ts`). The change is `edit/accessible.ts`, written through `writeChange` as every
 * change is. Like a fact, the mark changes no part of the building: the tool comes after
 * `grid_mark_source`.
 */
import { accessibleOfLine } from '@ongrid/floorplan/rooms'
import type { AccessibleRoute } from '@ongrid/floorplan/types/floorplan'
import { markAccessible, type AccessibleRequest } from '../edit/accessible'
import { listSchema, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const MARK_ACCESSIBLE_TOOL_NAME = 'grid_mark_accessible'

/** The most rooms, routes and lines one call takes, and the longest line. */
const MOST = 500
const LINE_MAX = 4000

/** A route written `[<from>] to <to>`. */
function routeOf(text: string, from: string): AccessibleRoute {
  const m = /^\s*(?:(\S+)\s+)?to\s+(\S+)\s*$/.exec(text)
  if (m === null) throw new ToolRefusal(`${from}: write a route as [<room>] to <room>: to bath, or bed to bath.`)
  return { ...(m[1] === undefined ? {} : { from: m[1] }), to: m[2]! }
}

/** What the call asks for, from its arguments and its lines. */
function requestOf(args: Record<string, unknown>): AccessibleRequest {
  const list = (key: string): string[] => (args[key] as string[] | undefined) ?? []
  const rooms = list('rooms').map((id, k) => ({ id, from: `rooms[${k}]` }))
  const routes: Array<{ route: AccessibleRoute; from: string }> = []
  const to = args['route_to'] as string | undefined
  const from = args['route_from'] as string | undefined
  if (to === undefined && from !== undefined) throw new ToolRefusal('route_from goes with route_to: the room the way leads to.')
  if (to !== undefined) routes.push({ route: { ...(from === undefined ? {} : { from }), to }, from: 'The route' })
  list('lines').forEach((line, k) => {
    const at = `lines[${k}]`
    try {
      const words = accessibleOfLine(line)
      if (words.route !== undefined) routes.push({ route: words.route, from: at })
      else for (const id of words.rooms) rooms.push({ id, from: at })
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(`${at}: ${error.message.replace(/^./, (c) => c.toLowerCase())}`)
      throw error
    }
  })
  return { rooms, routes, unmark: list('unmark'), unmarkRoutes: list('unmark_routes').map((text, k) => routeOf(text, `unmark_routes[${k}]`)), replace: args['replace'] === true }
}

const MARKED = objectSchema({ rooms: listSchema(STRING), routes: listSchema(objectSchema({ from: STRING, to: STRING }, ['to'])) }, ['rooms', 'routes'])

export const markAccessibleTool: GridTool = {
  name: MARK_ACCESSIBLE_TOOL_NAME,
  title: 'Mark what needs to be accessible',
  hint: 'change-plan',
  description:
    'Use this when the person says which rooms or ways need to be accessible: a wheelchair user\'s bedroom and bathroom, a step-free way in to the dining room, an accessible toilet. '
    + 'It keeps them in the plan\'s accessible mark, so grid_measure what=access measures those rooms and the ways to them (each door\'s clear width, each corridor\'s narrowest point, turning space, the steps on the way in) instead of every room. It is a mark of what is needed, never a finding: no answer says a room is accessible. '
    + 'Give rooms by id, one route by route_to and route_from (left out, from the entrance), or many as lines, each a rooms text line: accessible bath bed1; route accessible from bed1 to bath. unmark and unmark_routes (bed1 to bath, or to bath) take marks off; replace takes every one off first. A room already marked is said and kept. '
    + 'Do not use to measure: grid_measure what=access does. Rooms text writes the same with accessible at the end of a room line. It replaces the plan file unless out is given; the areas in its answer are square metres.',
  args: {
    plan: PLAN_ARG,
    rooms: { type: 'array', items: { id: true }, minItems: 1, maxItems: MOST, description: 'Rooms that need to be accessible, by id.', examples: [['bath', 'bed1']] },
    route_to: { type: 'string', id: true, description: 'One route that needs to be accessible: the room it leads to.', examples: ['dining'] },
    route_from: { type: 'string', id: true, description: 'The room the route starts in; left out, from the entrance.', examples: ['bed1'] },
    lines: { type: 'array', items: { maxLength: LINE_MAX }, minItems: 1, maxItems: MOST, description: 'Many at once, each a rooms text line: accessible <room> [<room> ...]; route accessible [from <room>] to <room>.', examples: [['accessible bath bed1', 'route accessible to dining']] },
    unmark: { type: 'array', items: { id: true }, minItems: 1, maxItems: MOST, description: 'Rooms whose mark is taken off first, by id.', examples: [['bed2']] },
    unmark_routes: { type: 'array', items: { maxLength: 200 }, minItems: 1, maxItems: MOST, description: 'Routes taken off first, each [<room>] to <room>.', examples: [['bed1 to bath', 'to dining']] },
    replace: { type: 'boolean', description: 'Take off every room and route marked before marking these.', examples: [true] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), accessible: MARKED } },
  run(args, context) {
    const request = requestOf(args)
    return writeChange(context, args, (survey) => markAccessible(survey, request))
  },
}
