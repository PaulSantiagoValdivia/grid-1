/**
 * ARE-99: grid_measure's free-floor route (`walk "free floor"`), its walk along a room's walls
 * (`along_walls`) and its map of the rooms and doorways (`what=graph`): the arguments and the
 * answers. `readTools.ts` hands these calls over here before its own route; the measuring is in
 * `quantities/freeWalk.ts`, `quantities/wallWalk.ts` and `quantities/wayMap.ts`.
 */
import { limit, planFloors, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { ROUTE_CATEGORY, routeHead } from '@ongrid/floorplan/rooms'
import { freeWalk, type FreeWalk, type FreeWalkRefusal, type UnusedDoorway, type WalkEnd } from '../quantities/freeWalk'
import { roomCalledById, type Survey } from '../quantities/survey'
import { displayFor, lengthText } from '../quantities/units'
import { wallWalk } from '../quantities/wallWalk'
import { wayMap, type WayMap } from '../quantities/wayMap'
import { floorArg, idInPlan, nearestIdText, roomArg, ToolRefusal, type Answer, type ArgSpec, type ArgSpecs } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The arguments grid_measure takes for these measures, beside its own. */
export const FREE_WALK_ARGS: ArgSpecs = {
  walk: { type: 'string', enum: ['rooms', 'free floor'], description: 'For route: rooms (the default) walks room to room from middle to doorway; free floor walks the floor that is free on one floor, door to door: round the fixtures, racks and columns and round walls standing in a room (a wall across a room is crossed only by its doorways), keeping half the body\'s width (width, else Grid\'s own 0.4 m) clear of them, the true shortest way to the end, or to the nearest way out by the walk, with the line walked (path), each doorway and each step (sill or change of floor level) on it. from or room may then be a door or opening, and to a door or opening, a room, outside, or a point (to_x, to_y).', examples: ['free floor'] },
  to_x: { type: 'number', length: true, description: 'For route with walk free floor, instead of to: the x of the point it ends at, in metres on the drawing.', examples: [12.5], minimum: -limit('largest'), maximum: limit('largest') },
  to_y: { type: 'number', length: true, description: 'For route with walk free floor, with to_x: the y of the point it ends at.', examples: [3], minimum: -limit('largest'), maximum: limit('largest') },
  step_limit: { type: 'number', length: true, description: 'For route with walk free floor: the highest step the body or robot climbs, in metres, such as 0.02; a doorway whose sill or change of floor level is higher is not used, and the answer names it. Every step is used, and listed, when left out.', examples: [0.02], minimum: 0, maximum: 10 },
  along_walls: { type: 'number', length: true, description: 'For route, with room and no to: walk the room along its walls at this offset in metres, keeping as far from its fixtures and columns: the loop, its corners and its length, as a cleaning robot or a patrol goes round.', examples: [0.3], minimum: 0.01, maximum: 50 },
}

const OWN = ['walk', 'to_x', 'to_y', 'step_limit', 'along_walls'] as const

/** Said under every free-floor walk. */
export const FREE_WALK_RULE =
  'Walked on the free floor of one floor: rooms joined by an open side walked as one floor, the fixtures that take floor, the columns and the walls standing in a room in the way, each kept half the body\'s width clear of; each doorway crossed at its middle, face to face through its wall; the shortest line that keeps to the free floor, turning at corners. Furniture, door leaves and anything the plan does not hold are not in the way.'

/** Said under every walk along the walls. */
export const WALL_WALK_RULE =
  'Walked round the room at the offset from every side of its outline and from its fixtures and columns, the corners mitred; a room narrower than twice the offset somewhere is walked in pieces.'

/** Said under every map of the rooms and doorways. */
export const WAY_MAP_RULE =
  'The rooms and the ways between them as the way-out check reads them: a door, a doorless opening or an open side between two rooms or to the outside, a stair or lift between floors; a doorway a fixture leaves no clear width in is listed as blocked. Middles are the centres of each room\'s widest circle clear of its fixtures, and points in metres on the drawing.'

/** Whether this call is one of these measures; refuses their arguments on any other. */
export function isFreeWalkCall(what: string, args: Readonly<Record<string, unknown>>): boolean {
  const given = OWN.filter((key) => args[key] !== undefined)
  if (what === 'graph') return true
  if (what !== 'route') {
    if (given.length > 0) throw new ToolRefusal(`what=${what} does not take ${given.join(', ')}: they are for what=route.`)
    return false
  }
  if (args['along_walls'] !== undefined) return true
  if (args['walk'] === 'free floor') return true
  const free = given.filter((key) => key !== 'walk')
  if (free.length > 0) throw new ToolRefusal(`${free.join(', ')} go with walk "free floor" (or along_walls with a room): add walk "free floor".`)
  return false
}

/** A free-floor route, a walk along the walls or the map, answered. */
export function freeWalkAnswer(what: string, args: Readonly<Record<string, unknown>>, survey: Survey): Answer {
  const units = displayFor(args['units'], args['decimal'], survey.plan)
  const L = (v: number): string => lengthText(v, units)
  if (what === 'graph') return graphAnswer(args, survey, L)
  if (args['along_walls'] !== undefined) return wallsAnswer(args, survey, L)
  return routeAnswer(args, survey, L)
}

type Length = (metres: number) => string

const ROUTE_ARGS = ['room', 'from', 'to', 'x', 'y', 'to_x', 'to_y', 'width', 'step_limit', 'floor', 'walk']

function strays(args: Readonly<Record<string, unknown>>, allowed: readonly string[], said: string): void {
  const all = ['room', 'from', 'to', 'x', 'y', 'wall', 'width', 'depth', 'diameter', 'under', 'clearance', 'name', 'start', 'end', 'floor', 'bands', 'per_kind', 'all', 'date', 'until', 'time', 'hours', 'utc_offset', 'areas', 'levels', ...OWN]
  const stray = all.filter((key) => args[key] !== undefined && !allowed.includes(key))
  if (stray.length > 0) throw new ToolRefusal(`${said} takes ${allowed.join(', ')}, not ${stray.join(', ')}.`)
}

/** A room, door or opening named as an end of a free-floor route. */
function endOf(survey: Survey, sent: unknown, argument: string): WalkEnd {
  const room = idInPlan(survey.plan.rooms.map((r) => r.id), sent)
  if (room !== undefined) return { room }
  const via = idInPlan(survey.plan.openings.map((o) => o.id), sent)
  if (via !== undefined) return { via }
  const known = [...survey.plan.rooms.map((r) => r.id), ...survey.plan.openings.map((o) => o.id)]
  throw new ToolRefusal(`The ${argument} named is neither a room nor a door or opening of this plan.${nearestIdText(sent, known)}`)
}

function refusalText(survey: Survey, r: FreeWalkRefusal, L: Length): string {
  const floorName = (id: string): string => planFloors(survey.plan).find((f) => f.id === id)?.name || id
  switch (r.why) {
    case 'unknown':
      return `${q(r.id)} is no room, door or opening Grid can walk to: it has no outline or its doorway is not found.`
    case 'other floor':
      return `${q(r.id)} is on ${q(floorName(r.floor))}: walk "free floor" keeps to one floor. Leave walk out for the way by the stairs.`
    case 'off the floor':
      return `The point ${L(r.point.x)}, ${L(r.point.y)} is on no room's floor.`
    case 'in the way':
      return `The point ${L(r.point.x)}, ${L(r.point.y)} stands in, or within half the body's width of, ${r.by.map(q).join(', ')}.`
    case 'no way out':
      return `There is no way out on ${q(floorName(r.floor))}: walk "free floor" keeps to one floor. Leave walk out for the way down the stairs.`
    case 'no way':
      return ['There is no way on the free floor between the two ends: what is in the way closes it, or no doorway joins them.', ...unusedLines(r.unused, L)].join('\n')
  }
}

function unusedLines(unused: readonly UnusedDoorway[], L: Length): string[] {
  return unused.map((u) =>
    u.why === 'step'
      ? `Not used: ${q(u.via)}, its step of ${L(u.figure!)} is higher than the step limit.`
      : u.why === 'narrow'
        ? `Not used: ${q(u.via)}, its ${L(u.figure!)} hole is narrower than the body.`
        : `Not used: ${q(u.via)}, blocked by ${(u.by ?? []).map(q).join(', ')}.`,
  )
}

function routeAnswer(args: Readonly<Record<string, unknown>>, survey: Survey, L: Length): Answer {
  strays(args, ROUTE_ARGS, 'what=route with walk "free floor"')
  if (args['room'] !== undefined && args['from'] !== undefined && args['room'] !== args['from']) throw new ToolRefusal('what=route takes from or room, where it starts, not two different ones.')
  if ((args['x'] === undefined) !== (args['y'] === undefined)) throw new ToolRefusal('what=route takes x and y together: the point it starts from.')
  if ((args['to_x'] === undefined) !== (args['to_y'] === undefined)) throw new ToolRefusal('what=route takes to_x and to_y together: the point it ends at.')
  const startId = args['from'] ?? args['room']
  if (startId !== undefined && args['x'] !== undefined) throw new ToolRefusal('what=route starts at from (or room) or at the point x, y, not both.')
  if (startId === undefined && args['x'] === undefined) throw new ToolRefusal('what=route with walk "free floor" needs where it starts: from (a room, door or opening) or the point x, y.')
  if (args['to'] !== undefined && args['to_x'] !== undefined) throw new ToolRefusal('what=route ends at to or at the point to_x, to_y, not both.')
  if (args['to'] === undefined && args['to_x'] === undefined) throw new ToolRefusal('what=route with walk "free floor" needs where it ends: to (a room, door or opening, or "outside") or the point to_x, to_y.')
  const from: WalkEnd = startId !== undefined ? endOf(survey, startId, 'from') : { point: { x: args['x'] as number, y: args['y'] as number } }
  const to: WalkEnd = args['to'] === 'outside' ? { outside: true } : args['to'] !== undefined ? endOf(survey, args['to'], 'to') : { point: { x: args['to_x'] as number, y: args['to_y'] as number } }
  const floor = floorArg(survey.plan, args['floor'])
  const answer = freeWalk(survey, from, to, {
    ...(args['width'] === undefined ? {} : { width: args['width'] as number }),
    ...(args['step_limit'] === undefined ? {} : { stepLimit: args['step_limit'] as number }),
    ...(floor === undefined ? {} : { floor }),
  })
  if (answer.walk === null) {
    return { text: [refusalText(survey, answer.refused, L), FREE_WALK_RULE].join('\n'), data: { what: 'route', answer: { found: false, walk: 'free floor', ...answer.refused }, rule: FREE_WALK_RULE } }
  }
  return { text: [...walkLines(survey, answer.walk, L, args['step_limit'] as number | undefined), FREE_WALK_RULE].join('\n'), data: { what: 'route', answer: { found: true, walk: 'free floor', ...answer.walk }, rule: FREE_WALK_RULE } }
}

/** The most corners of the line written out in words; the data holds them all. */
const PATH_WORDS_MOST = 40

function walkLines(survey: Survey, w: FreeWalk, L: Length, stepLimit: number | undefined): string[] {
  const name = (id: string): string => (id === 'outside' ? 'outside' : survey.byId.has(id) ? q(roomCalledById(survey, id)) : q(id))
  const point = (p: Vec2): string => `(${L(p.x)}, ${L(p.y)})`
  const lines: string[] = [`Walked on the free floor, ${L(w.length)}, from ${point(w.from.point)} (${w.from.at}) to ${point(w.to.point)} (${w.to.at}).`]
  if (w.exit !== undefined) {
    const others = w.others.map((o) => `${q(o.at)} ${o.length === null ? 'not reached' : L(o.length)}`)
    lines.push(`Nearest way out by the walk: ${q(w.exit)}, of ${w.others.length + 1}.${others.length === 0 ? '' : ` Others: ${others.join(', ')}.`}`)
  }
  lines.push(w.doorways.length === 0 ? 'No doorway on the way.' : `Doorways: ${w.doorways.map((d) => `${d.type} ${q(d.via)}${d.width === null ? '' : ` ${L(d.width)}`} into ${name(d.into)}`).join(', then ')}.`)
  const stepWord = (s: FreeWalk['steps'][number]): string => (s.kind === 'sill' ? `a sill of ${L(s.height)} at ${q(s.at)}` : `${L(s.height)} ${s.up === true ? 'up' : 'down'} at ${q(s.at)}`)
  lines.push(w.steps.length === 0 ? `No step on the way that the plan shows${stepLimit === undefined ? '' : `, none over the step limit of ${L(stepLimit)}`}.` : `Steps: ${w.steps.map(stepWord).join('; ')}${stepLimit === undefined ? '' : `, none over the step limit of ${L(stepLimit)}`}.`)
  lines.push(...unusedLines(w.unused, L))
  if (w.around.length > 0) lines.push(`Round: ${w.around.map(q).join(', ')}, keeping ${L(w.clearance)} clear.`)
  lines.push(`Each room's share: ${w.legs.map((leg) => `${name(leg.room)} ${L(leg.length)}`).join(', ')}, and ${L(w.through)} through the walls.`)
  const shown = w.path.slice(0, PATH_WORDS_MOST).map(point).join(' → ')
  lines.push(`The line walked: ${shown}${w.path.length > PATH_WORDS_MOST ? ` and ${w.path.length - PATH_WORDS_MOST} more points (in path)` : ''}.`)
  return lines
}

function wallsAnswer(args: Readonly<Record<string, unknown>>, survey: Survey, L: Length): Answer {
  strays(args, ['room', 'from', 'along_walls', 'walk'], 'what=route with along_walls')
  const id = roomArg(survey.plan, args['room'] ?? args['from'])
  const room = survey.byId.get(id)
  const offset = args['along_walls'] as number
  const walked = room === undefined || room.polygon.length < 3 ? null : wallWalk(survey, room, offset)
  if (walked === null || walked.loops.length === 0) {
    const text = [`${q(roomCalledById(survey, id))} has no floor left ${L(offset)} from its walls${walked === null ? ', or no outline Grid can draw' : ''}.`, WALL_WALK_RULE].join('\n')
    return { text, data: { what: 'route', answer: { found: false, room: id, offset }, rule: WALL_WALK_RULE } }
  }
  const lines = [`Round ${q(roomCalledById(survey, id))} at ${L(offset)} from its walls: ${walked.loops.length === 1 ? `one loop, ${L(walked.loops[0]!.length)}` : `${walked.loops.length} loops, the room too narrow somewhere to pass: ${walked.loops.map((l) => L(l.length)).join(', ')}`}.`]
  walked.loops.forEach((loop, i) => {
    const shown = loop.path.slice(0, PATH_WORDS_MOST).map((p) => `(${L(p.x)}, ${L(p.y)})`).join(' → ')
    lines.push(`${walked.loops.length === 1 ? 'Its corners' : `Loop ${i + 1}'s corners`}: ${shown}${loop.path.length > PATH_WORDS_MOST ? ` and ${loop.path.length - PATH_WORDS_MOST} more` : ''}.`)
  })
  if (walked.around.length > 0) lines.push(`Kept clear of ${walked.around.map(q).join(', ')}.`)
  return { text: [...lines, WALL_WALK_RULE].join('\n'), data: { what: 'route', answer: { found: true, ...walked }, rule: WALL_WALK_RULE } }
}

function graphAnswer(args: Readonly<Record<string, unknown>>, survey: Survey, L: Length): Answer {
  strays(args, ['floor'], 'what=graph')
  const floor = floorArg(survey.plan, args['floor'])
  const map: WayMap = wayMap(survey, floor)
  const name = (id: string): string => (id === 'outside' ? 'outside' : survey.byId.has(id) ? q(roomCalledById(survey, id)) : q(id))
  const lines: string[] = [`${map.rooms.length} ${map.rooms.length === 1 ? 'room' : 'rooms'}, ${map.doorways.length} ${map.doorways.length === 1 ? 'way' : 'ways'} between them and out, ${map.joins.length} ${map.joins.length === 1 ? 'stair or lift' : 'stairs and lifts'} between floors.`]
  for (const f of map.floors) {
    const rooms = map.rooms.filter((r) => r.floor === f.id)
    const ways = map.doorways.filter((d) => d.floor === f.id)
    lines.push(`${q(f.name)}: ${rooms.map((r) => `${name(r.id)} at (${L(r.middle.x)}, ${L(r.middle.y)})`).join(', ') || 'no rooms'}.`)
    for (const d of ways) {
      const extra = [d.width === null ? null : L(d.width), d.sill > 0 ? `sill ${L(d.sill)}` : null, d.step === null ? null : `step ${L(d.step.rise)} up into ${name(d.step.upper)}`, d.blockedBy.length === 0 ? null : `blocked by ${d.blockedBy.map(q).join(', ')}`].filter((x): x is string => x !== null)
      lines.push(`  ${d.type} ${q(d.via)}: ${d.rooms.map(name).join(' – ')}${extra.length === 0 ? '' : ` (${extra.join(', ')})`}.`)
    }
  }
  for (const j of map.joins) lines.push(`${j.kind} ${q(j.via)}: ${name(j.lower.room)} up to ${name(j.upper.room)}.`)
  return { text: [...lines, WAY_MAP_RULE].join('\n'), data: { what: 'graph', answer: map, rule: WAY_MAP_RULE } }
}

/** grid_view's route: two ends, walked on the free floor and drawn on the plan. */
export const ROUTE_VIEW_ARG: ArgSpec = {
  type: 'array',
  description: 'For plan: a route to draw, [from, to], each a room, door or opening by id, to also "outside": walked on the free floor as grid_measure what=route walk "free floor" walks it, its line drawn with an arrow at its end and the doorways it passes picked out, on its floor unless floor names one. Nothing drawn when left out.',
  examples: [['office', 'outside'], ['d-west', 'd-east']],
  items: { id: true },
  minItems: 2,
  maxItems: 2,
}

/** The id the drawn route goes by, kept clear of the plan's own sketch ids. */
const ROUTE_ID = 'walked-route'

/**
 * ARE-99: grid_view's route: `plan` with the walk from `ends[0]` to `ends[1]` added as a route
 * line (a sketch line with its head, as SHT-22 draws a route), drawn only, never written; the
 * doorways it passes, to pick out; its floor; and the line said under the picture.
 */
export function routeOnPlan(plan: FloorPlan, survey: Survey, ends: readonly string[]): { plan: FloorPlan; floor: string; doorways: string[]; line: string } {
  const from = endOf(survey, ends[0], 'route\'s first id')
  const to: WalkEnd = ends[1] === 'outside' ? { outside: true } : endOf(survey, ends[1], 'route\'s second id')
  const answer = freeWalk(survey, from, to)
  const L: Length = (v) => lengthText(v, displayFor(undefined, undefined, survey.plan))
  if (answer.walk === null) throw new ToolRefusal(`route: ${refusalText(survey, answer.refused, L)}`)
  const w = answer.walk
  const shaft = w.path.map((p): [number, number] => [p.x, p.y])
  const head = routeHead(shaft) ?? []
  const taken = new Set((plan.sketch ?? []).map((item) => item.id))
  let id = ROUTE_ID
  for (let i = 2; taken.has(id); i++) id = `${ROUTE_ID}-${i}`
  const line = { id, kind: 'line' as const, category: ROUTE_CATEGORY, floor: w.floor, points: [...shaft, ...head].map((p): [number, number] => [p[0], p[1]]) }
  const doorways = [...new Set(w.doorways.map((d) => d.via).filter((via) => plan.openings.some((o) => o.id === via)))]
  const said = `The route ${q(ends[0]!)} to ${q(ends[1]!)} is drawn with an arrow at its end, walked on the free floor: ${L(w.length)}${w.exit === undefined ? '' : ` by ${q(w.exit)}`}${doorways.length === 0 ? '' : `, through ${doorways.map(q).join(', ')}, picked out`}${w.around.length === 0 ? '' : `, round ${w.around.map(q).join(', ')}`}.`
  return { plan: { ...plan, sketch: [...(plan.sketch ?? []), line] }, floor: w.floor, doorways, line: said }
}
