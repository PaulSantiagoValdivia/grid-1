/** ARE-101: the `via` argument of `grid_measure what=route`: the rooms a route goes through, in order. */
import type { FloorPlan } from '@ongrid/floorplan'
import { ToolRefusal, roomArg } from './toolkit'

export const VIA_ARG = {
  type: 'array',
  description: 'For route: the rooms to go through, in the order to visit them, between room (where it starts) and to (where it ends). The answer gives the whole walked length, each leg\'s length, and names any leg that goes through a room before its turn in this order. Each leg is walked from the middle of one room to the middle of the next; x, y, start, end, floor and width are not taken with it.',
  examples: [['gallery-2', 'gallery-3']],
  items: { maxLength: 200 },
  minItems: 1,
  maxItems: 40,
} as const

/** The room ids in `via`, each checked against the plan; refuses the arguments a set order does not take. */
export function viaRoomIds(plan: FloorPlan, args: Record<string, unknown>): string[] {
  const clash = ['x', 'y', 'start', 'end', 'floor', 'width'].filter((key) => args[key] !== undefined)
  if (clash.length > 0) throw new ToolRefusal(`what=route with via goes from the middle of one room to the middle of the next: it takes room, via and to, not ${clash.join(', ')}.`)
  return (args['via'] as unknown[]).map((id) => roomArg(plan, id, 'via'))
}
