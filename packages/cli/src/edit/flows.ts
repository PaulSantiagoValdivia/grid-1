/**
 * A named flow drawn through the rooms and doors it passes (CMD-99, `grid_draw_flow`): a patch of
 * the plan's own `sketch`, as every change is. The flow is a route (SHT-22) whose category is
 * `flow-<kind>` and whose id is its name, so the drawing, every export and rooms text carry it as
 * any route; what it passes and the doors it shares are the core's reading (`geometry/flows.ts`).
 *
 * The steps are rooms and doors by id, on one floor. Between two rooms named one after another
 * the door joining them is found (the first by the plan's order when several do, said so); between
 * two doors, the room they share. Each room is passed at the point farthest from its walls and each
 * door at its middle on its wall's axis. A flow of the same name is drawn again; one named in
 * `remove` is taken out first. Any step that cannot be followed refuses the whole call, naming it.
 */
import { flowCategory, flowItems, flowKindOf, openingRooms, openingPoint, planFlows, poleOfInaccessibility, sharedFlowDoors, tryRoomShape, indexPlan, floorOf, type PlanFlow, type SharedFlowDoor } from '@ongrid/floorplan/geometry'
import { routeHead } from '@ongrid/floorplan/rooms'
import { DEFAULT_FLOOR_ID, type FloorPlan, type Opening, type SketchItem } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

export interface FlowRequest {
  /** The flow to draw, or null to take flows out only. */
  readonly draw: { readonly name?: string; readonly kind: string; readonly through: readonly string[] } | null
  /** Names of flows to take out, before the one drawn. */
  readonly remove: readonly string[]
}

/** What a flow passes, in order: a room or a door, by id. */
type Step = { readonly room: string } | { readonly door: string }

/** What the call drew and what the plan's flows are after it. */
export interface FlowsDrawn {
  readonly drawn: PlanFlow | null
  readonly flows: readonly PlanFlow[]
  readonly shared: readonly SharedFlowDoor[]
}

const listed = (ids: readonly string[]): string => `${ids.slice(0, 20).join(', ')}${ids.length > 20 ? ` and ${ids.length - 20} more` : ''}`
const settled = (value: number): number => {
  const r = Math.round(value * 10000) / 10000
  return Object.is(r, -0) ? 0 : r
}

/** The ways a person may pass: every opening that is not a window. */
const passable = (plan: FloorPlan): Opening[] => plan.openings.filter((opening) => opening.type !== 'window')

/** The floor an opening is on: its wall's. */
const openingFloor = (plan: FloorPlan, opening: Opening): string | null => {
  const wall = plan.walls.find((w) => w.id === opening.wall)
  return wall === undefined ? null : floorOf(wall)
}

/** The steps named, read as rooms and doors, with the doors and rooms between them filled in, and a line for each door chosen. */
function followed(plan: FloorPlan, through: readonly string[]): { steps: Step[]; floor: string; said: string[] } {
  const rooms = new Map(plan.rooms.map((room) => [room.id, room]))
  const doors = new Map(passable(plan).map((opening) => [opening.id, opening]))
  const unknown = through.filter((id) => !rooms.has(id) && !doors.has(id))
  if (unknown.length > 0) {
    const windows = unknown.filter((id) => plan.openings.some((o) => o.id === id))
    if (windows.length > 0) throw new EditRefused(`${listed(windows)} ${windows.length === 1 ? 'is a window' : 'are windows'}: a flow passes rooms and doors only.`)
    throw new EditRefused(`The plan has no room or door ${listed(unknown)}. Its rooms are ${listed([...rooms.keys()])}; its doors ${doors.size === 0 ? 'none' : listed([...doors.keys()])}.`)
  }
  const sides = new Map<string, readonly [string | null, string | null]>()
  const sidesOf = (id: string): readonly [string | null, string | null] => {
    if (!sides.has(id)) sides.set(id, openingRooms(plan, doors.get(id)!))
    return sides.get(id)!
  }
  const floorOfStep = (id: string): string | null => (rooms.has(id) ? floorOf(rooms.get(id)!) : openingFloor(plan, doors.get(id)!))
  const floors = [...new Set(through.map(floorOfStep))]
  if (floors.length !== 1 || floors[0] === null) throw new EditRefused(`A flow is drawn on one floor, and ${listed(through)} are on ${listed(floors.map((f) => f ?? 'no floor'))}. Draw one flow on each floor, each with a name of its own.`)
  const floor = floors[0]
  const steps: Step[] = []
  const said: string[] = []
  through.forEach((id, k) => {
    const last = k === 0 ? null : through[k - 1]!
    if (rooms.has(id)) {
      if (last !== null && rooms.has(last)) {
        if (last === id) throw new EditRefused(`${id} is named twice in a row: name each room once, with the door it leaves by between.`)
        const joining = [...doors.keys()].filter((door) => openingFloor(plan, doors.get(door)!) === floor && sidesOf(door).includes(last) && sidesOf(door).includes(id))
        if (joining.length === 0) throw new EditRefused(`No door joins ${last} and ${id}: name the rooms between them, or add a door (grid_add_opening).`)
        if (joining.length > 1) said.push(`${joining.length} doors join ${last} and ${id}: the flow goes through ${joining[0]}. Name another of ${listed(joining.slice(1))} in through to draw it there.`)
        steps.push({ door: joining[0]! })
      }
      if (last !== null && doors.has(last) && !sidesOf(last).includes(id)) throw new EditRefused(`Door ${last} does not open into ${id}: it joins ${sidesOf(last).map((r) => r ?? 'the outside').join(' and ')}.`)
      steps.push({ room: id })
      return
    }
    if (last !== null && rooms.has(last) && !sidesOf(id).includes(last)) throw new EditRefused(`Door ${id} does not open into ${last}: it joins ${sidesOf(id).map((r) => r ?? 'the outside').join(' and ')}.`)
    if (last !== null && doors.has(last)) {
      const room = sidesOf(id).find((r): r is string => r !== null && sidesOf(last).includes(r))
      if (room === undefined) throw new EditRefused(`Doors ${last} and ${id} open into no room both: name the room between them.`)
      steps.push({ room })
    }
    steps.push({ door: id })
  })
  return { steps, floor, said }
}

/** Where a flow passes each step: a room's point farthest from its walls, a door's middle. */
function pointsOf(plan: FloorPlan, steps: readonly Step[]): [number, number][] {
  const index = indexPlan(plan)
  const points: [number, number][] = []
  for (const step of steps) {
    let at: { x: number; y: number } | null
    if ('room' in step) {
      const shape = tryRoomShape(plan.rooms.find((r) => r.id === step.room)!, index)
      if (shape === null) throw new EditRefused(`Room ${step.room} has no outline Grid can work out, so no flow can pass it: grid_check says why.`)
      at = poleOfInaccessibility(shape.polygon, undefined, shape.holes).point
    } else {
      at = openingPoint(plan, plan.openings.find((o) => o.id === step.door)!)
      if (at === null) throw new EditRefused(`Door ${step.door} has no place Grid can work out, so no flow can pass it: grid_check says why.`)
    }
    const point: [number, number] = [settled(at.x), settled(at.y)]
    const prior = points.at(-1)
    if (prior === undefined || prior[0] !== point[0] || prior[1] !== point[1]) points.push(point)
  }
  return points
}

/** The next free `flow-<n>` among the drawing's ids. */
function freeName(taken: ReadonlySet<string>): string {
  for (let n = 1; ; n++) if (!taken.has(`flow-${n}`)) return `flow-${n}`
}

/** A step as a line says it. */
const stepText = (step: Step): string => ('room' in step ? step.room : `door ${step.door}`)

/** A flow as a line says it: its name, kind, floor, rooms and doors. */
export function flowLine(flow: PlanFlow): string {
  return `${flow.id}, ${flow.kind} flow on ${flow.floor}: rooms ${flow.rooms.length === 0 ? 'none' : flow.rooms.join(', ')}; doors ${flow.doors.length === 0 ? 'none' : flow.doors.join(', ')}`
}

/** The doors flows of different kinds share, as lines; one line saying there are none. */
export function sharedLines(shared: readonly SharedFlowDoor[]): string[] {
  if (shared.length === 0) return ['No door is passed by flows of different kinds.']
  return [`Doors passed by flows of different kinds (grid_check names each): ${shared.length}`, ...shared.map((s) => `  ${s.door}: ${s.flows.map((f) => `${f.id} (${f.kind})`).join(', ')}`)]
}

/** The plan with the flows taken out and the one drawn, and a line for each. */
export function drawFlows(survey: Survey, request: FlowRequest): { patch: Patch; result: FlowsDrawn } {
  const plan = survey.plan
  const sketch = plan.sketch ?? []
  if (request.draw === null && request.remove.length === 0) throw new EditRefused('Give a flow to draw (kind and through) or flows to take out (remove).')
  const flows = new Set(flowItems(plan).map((item) => item.id))
  const unknown = request.remove.filter((id) => !flows.has(id))
  if (unknown.length > 0) throw new EditRefused(`The plan has no flow ${listed(unknown)}. ${flows.size === 0 ? 'Its drawing carries none.' : `Its flows are ${listed([...flows])}.`}`)
  let kept: SketchItem[] = sketch.filter((item) => !request.remove.includes(item.id))
  const said: string[] = request.remove.length === 0 ? [] : [`Took out the flow${request.remove.length === 1 ? '' : 's'} ${listed(request.remove)}.`]
  let drawnId: string | null = null
  if (request.draw !== null) {
    const { kind, through } = request.draw
    if (flowKindOf(flowCategory(kind)) === null) throw new EditRefused('kind names the flow\'s kind: clean, dirty, staff, material or a word of your own.')
    const taken = new Set([...kept.map((item) => item.id), ...(plan.annotations ?? []).map((note) => note.id)])
    const name = request.draw.name ?? freeName(taken)
    const same = kept.find((item) => item.id === name)
    if (same !== undefined && flowKindOf(same.category) === null) throw new EditRefused(`The drawing has ${name} already, and it is no flow. Give the flow a name of its own.`)
    if ((plan.annotations ?? []).some((note) => note.id === name)) throw new EditRefused(`The drawing has ${name} already, a ${(plan.annotations ?? []).find((note) => note.id === name)!.kind}. Give the flow a name of its own.`)
    const { steps, floor, said: chosen } = followed(plan, through)
    const shaft = pointsOf(plan, steps)
    const head = routeHead(shaft)
    if (shaft.length < 2 || head === null) throw new EditRefused(`${listed(through)} give the flow one point only: name at least two rooms or doors apart.`)
    const item: SketchItem = { id: name, kind: 'line', category: flowCategory(kind), ...(floor === DEFAULT_FLOOR_ID ? {} : { floor }), points: [...shaft, ...head.map((p): [number, number] => [p[0], p[1]])] }
    kept = same === undefined ? [...kept, item] : kept.map((k) => (k.id === name ? item : k))
    drawnId = name
    said.push(`${same === undefined ? 'Drew' : 'Drew again'} the ${kind} flow ${name} on ${floor}, with its arrowhead at its end: ${steps.map(stepText).join(', ')}.`, ...chosen)
  }
  const after = planFlows({ ...plan, sketch: kept })
  const shared = sharedFlowDoors(plan, after)
  said.push(...(after.length === 0 ? ['The drawing now carries no flows.'] : ['The drawing now carries these flows:', ...after.map((flow) => `  ${flowLine(flow)}`)]), ...sharedLines(shared))
  return {
    patch: { ...emptyPatch(said), plan: { sketch: kept.length === 0 ? null : kept } },
    result: { drawn: after.find((flow) => flow.id === drawnId) ?? null, flows: after, shared },
  }
}
