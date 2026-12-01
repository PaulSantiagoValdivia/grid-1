/**
 * ARE-105: `grid_measure what=capacity`, how many places fit a room by a module: its arguments,
 * their refusals, its line in the tool's description and its answer. The tiling is
 * `quantities/capacity.ts`; the words are the message files' `capacity.*`.
 */
import { compassPoint } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said, type MessageKey, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { CAPACITY_MODULES, capacityFacing, gridModule, roomCapacity, type CapacityFacingAsk, type CapacityModule, type CapacityModuleName } from '../quantities/capacity'
import { roomCalled, type Survey, type SurveyRoom } from '../quantities/survey'
import { areaText, lengthText, ownLengthText } from '../quantities/units'
import { ToolRefusal, type ArgSpecs } from './toolkit'

/** What `what=capacity` does, for grid_measure's description. */
export const CAPACITY_MEASURE_TEXT =
  'what=capacity counts how many places fit a room (room) by a module, so "how many people can pray here", "how many seats on pews" or "how many desks fit this zone" is never counted by hand or by placing items one by one: '
  + 'it tiles the room\'s floor with the module (module prayer, seat or desk, Grid\'s own sizes; or width along a row and depth from row to row, your own) in rows facing wall (the first row against it) or a compass bearing (bearing, such as the way a prayer hall faces), the longest side when neither is given, '
  + 'keeping clear of the fixtures and columns, and gives the places, row by row, and the floor each takes; a count of what fits the floor, never how many people a room may hold. '

/** The arguments `grid_measure what=capacity` takes beyond room, wall, width and depth. */
export const CAPACITY_MEASURE_ARGS: ArgSpecs = {
  module: { type: 'string', enum: [...CAPACITY_MODULES], description: 'For capacity: one of Grid\'s own modules, instead of width and depth: prayer (one place to pray), seat (a seat in a row or a place on a pew) or desk (a desk with its chair). Their sizes are Grid\'s own, in its tolerance table, not a code\'s.', examples: ['prayer', 'desk'] },
  bearing: { type: 'number', description: 'For capacity, instead of wall: the compass bearing in degrees the places face, clockwise from the north the plan states, such as the way a prayer hall faces.', examples: [118.5, 90], minimum: 0, maximum: 360 },
}

/** The arguments capacity reads, as the tool hands them over. */
export interface CapacityArgs {
  readonly module?: unknown
  readonly width?: unknown
  readonly depth?: unknown
  readonly wall?: unknown
  readonly bearing?: unknown
}

/** The module asked for: Grid's named one, or the person's width and depth. */
function moduleOf(args: CapacityArgs): CapacityModule {
  const own = args.width !== undefined || args.depth !== undefined
  if (args.module !== undefined && own) throw new ToolRefusal('what=capacity takes module, or width and depth: one of them.')
  if (args.module !== undefined) return gridModule(args.module as CapacityModuleName)
  if (!own) throw new ToolRefusal('what=capacity needs a module: module (prayer, seat or desk, Grid\'s own sizes), or width and depth, your own.')
  if (args.width === undefined || args.depth === undefined) throw new ToolRefusal('Your module needs both width and depth.')
  return { width: args.width as number, depth: args.depth as number, name: null }
}

/** The way asked for: a wall, a bearing, or neither. */
function facingAsk(args: CapacityArgs): CapacityFacingAsk {
  if (args.wall !== undefined && args.bearing !== undefined) throw new ToolRefusal('what=capacity faces wall or bearing, not both.')
  if (args.wall !== undefined) return { wall: args.wall as string }
  if (args.bearing !== undefined) return { bearing: args.bearing as number }
  return null
}

const degrees = (value: number): string => String(Math.round(value * 10) / 10 + 0)

/** The answer to `what=capacity` for one room, worded, with its data and rule. */
export function capacityMeasure(survey: Survey, room: SurveyRoom, args: CapacityArgs, units: Display): { text: string; data: Record<string, unknown>; rule: string } {
  const module = moduleOf(args)
  const ask = facingAsk(args)
  const facing = capacityFacing(survey.plan, room, ask)
  if (facing === null) {
    if (ask !== null && 'wall' in ask) throw new ToolRefusal(`Room ${JSON.stringify(room.facts.id)} has no side on wall ${JSON.stringify(ask.wall)}: name a wall its outline lies on, or give a bearing.`)
    throw new ToolRefusal('That room has no side Grid can measure from; grid_check says why.')
  }
  const found = roomCapacity(survey.plan, room, module, facing)
  const L = (v: number): string => (module.name === null ? ownLengthText(v, units) : lengthText(v, units))
  const size = { width: L(module.width), depth: L(module.depth) }
  const moduleSaid = said(`capacity.module.${module.name ?? 'yours'}` as MessageKey, size)
  const point = said(`describe.way.${compassPoint(facing.bearing)}` as MessageKey)
  const facingSaid: Said = facing.found === 'bearing'
    ? said('capacity.facing.bearing', { point, bearing: degrees(facing.bearing) })
    : facing.found === 'wall'
      ? said('capacity.facing.wall', { wall: name(facing.wall!), point, bearing: degrees(facing.bearing) })
      : said('capacity.facing.longest', { point, bearing: degrees(facing.bearing) })
  const roomName = name(roomCalled(room.facts))
  const lines = [found.places === 0
    ? english(said('capacity.none', { room: roomName, module: moduleSaid, facing: facingSaid, floor: areaText(found.floor, units) }))
    : english(said('capacity.line', { room: roomName, places: found.places, module: moduleSaid, facing: facingSaid, rows: found.rows.length, floor: areaText(found.floor, units), per: areaText(found.perPlace!, units) }))]
  if (found.rows.length > 1) lines.push(english(said('capacity.rows', { rows: joined(found.rows.map((row) => num(String(row.places))), 'join.comma') })))
  const kept = [...found.clearOf.fixtures, ...found.clearOf.columns]
  if (kept.length > 0) lines.push(english(said('capacity.clear', { parts: joined(kept.map((id) => name(id)), 'join.comma', 'join.and') })))
  if (!facing.northStated && facing.found === 'bearing') lines.push(english(said('capacity.noNorth')))
  const rule = english(said('capacity.rule'))
  lines.push(rule)
  return {
    text: lines.join('\n'),
    data: {
      room: found.room,
      module: { ...found.module, from: module.name === null ? 'yours' : 'grid' },
      facing: { bearing: Math.round(facing.bearing * 10) / 10 + 0, point: compassPoint(facing.bearing), wall: facing.wall, found: facing.found, northStated: facing.northStated },
      places: found.places,
      rows: found.rows,
      floor: found.floor,
      perPlace: found.perPlace,
      clearOf: found.clearOf,
    },
    rule,
  }
}
