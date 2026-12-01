/** ARE-101: the `via` argument of `grid_measure what=route`: the rooms a route goes through, in order. */
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { ToolRefusal, roomArg } from './toolkit'

export const VIA_ARG = {
  type: 'array',
  description: say('en', 'route.via.argument'),
  examples: [['gallery-2', 'gallery-3']],
  items: { maxLength: 200 },
  minItems: 1,
  maxItems: 40,
} as const

/** The room ids in `via`, each checked against the plan; refuses the arguments a set order does not take. */
export function viaRoomIds(plan: FloorPlan, args: Record<string, unknown>): string[] {
  const clash = ['x', 'y', 'start', 'end', 'floor', 'width'].filter((key) => args[key] !== undefined)
  if (clash.length > 0) throw new ToolRefusal(say('en', 'route.via.clash', { keys: clash.join(', ') }))
  return (args['via'] as unknown[]).map((id) => roomArg(plan, id, 'via'))
}
