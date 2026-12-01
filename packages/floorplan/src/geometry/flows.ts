/**
 * Named flows between rooms (CMD-99): a clean, dirty, staff or material flow drawn through the
 * building, and the doors flows of different kinds share.
 *
 * A flow is a route on the drawing (SHT-22: a sketch line with its arrowhead, `routeShaft`) whose
 * category is `flow-<kind>`, its id its name. The plan holds it as it holds any route, so every
 * drawing, export and the rooms text read-back carry it; nothing here adds to the schema. What a
 * flow passes is read from where it is drawn, never stored: the doors and doorless openings its
 * line crosses on their wall's axis, and the rooms its points stand in.
 *
 * Pure: a plan in, flows and issues out.
 */

import type { SketchItem } from '../types/floorplan'
import type { FloorPlan, Opening, PlanIndex } from './plan'
import { indexPlan } from './plan'
import type { Issue } from './validate'
import { floorOf } from './floors'
import { tryRoomShape } from './room'
import { pointInPolygon } from './innerPoint'
import { area, type Vec2 } from './vec2'
import { wallLength, wallPointAt } from './wall'
import { tolerance } from './tolerances'
import { routeShaft } from '../rooms/notes'
import { english, joined, name, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'

/** What a flow's category starts with: `flow-clean`, `flow-dirty`. */
export const FLOW_CATEGORY_PREFIX = 'flow-'

/**
 * The kinds of flow Grid has a look of its own for, in the order the key lists them. Any other
 * word is a kind too, drawn in the look of the kinds past these.
 */
export const FLOW_KINDS = ['clean', 'dirty', 'staff', 'material', 'patient', 'visitor', 'waste', 'goods'] as const

/** The category a flow of a kind is drawn under. */
export const flowCategory = (kind: string): string => `${FLOW_CATEGORY_PREFIX}${kind}`

/** The kind of a flow's category, or null for a category that names no flow. */
export function flowKindOf(category: string): string | null {
  if (!category.startsWith(FLOW_CATEGORY_PREFIX)) return null
  const kind = category.slice(FLOW_CATEGORY_PREFIX.length)
  return kind === '' ? null : kind
}

/** One flow on the plan, as it is drawn. */
export interface PlanFlow {
  /** Its name: the route's id. */
  readonly id: string
  readonly kind: string
  readonly floor: string
  /** Its line, without its arrowhead, in plan metres. */
  readonly points: readonly Vec2[]
  /** The doors and doorless openings its line passes through, by id, in the order it reaches them. */
  readonly doors: readonly string[]
  /** The rooms its points stand in, by id, in order, each once in a row; a point in no room is left out. */
  readonly rooms: readonly string[]
}

/** A door passed by flows of more than one kind. */
export interface SharedFlowDoor {
  readonly door: string
  /** Each flow through it, by id, with its kind, in the plan's order. */
  readonly flows: readonly { readonly id: string; readonly kind: string }[]
}

type P = readonly [number, number]
const vec = (p: P): Vec2 => ({ x: p[0], y: p[1] })

/** The least distance from a point to a segment. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** The least distance between two segments: none when they cross. */
function betweenSegments(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number {
  const o = (p: Vec2, q: Vec2, r: Vec2): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = o(c, d, a)
  const d2 = o(c, d, b)
  const d3 = o(a, b, c)
  const d4 = o(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  return Math.min(toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b))
}

/** An opening's width on its wall's axis, from one jamb to the other; null when its wall is not found. */
export function openingAxisSpan(plan: FloorPlan, opening: Opening): readonly [Vec2, Vec2] | null {
  const wall = plan.walls.find((w) => w.id === opening.wall)
  if (wall === undefined) return null
  try {
    const length = wallLength(wall)
    const from = Math.min(Math.max(0, opening.offset), length)
    const to = Math.min(Math.max(0, opening.offset + opening.width), length)
    const a = wallPointAt(wall, from)
    const b = wallPointAt(wall, to)
    return [a, b].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ? [a, b] : null
  } catch {
    return null
  }
}

/** Whether a flow's line passes through an opening: one of its legs comes within `flowAtDoor` of the opening's width on the axis. */
function passes(points: readonly Vec2[], span: readonly [Vec2, Vec2]): number {
  const reach = tolerance('flowAtDoor')
  for (let k = 0; k + 1 < points.length; k++) if (betweenSegments(points[k]!, points[k + 1]!, span[0], span[1]) <= reach) return k
  return -1
}

/** The flows a plan's sketch holds: each route whose category names a flow. */
export function flowItems(plan: Pick<FloorPlan, 'sketch'>): SketchItem[] {
  return (plan.sketch ?? []).filter((item) => flowKindOf(item.category) !== null && routeShaft(item) !== null)
}

/** Every flow on the plan, in the sketch's order, with the doors it passes and the rooms it stands in. */
export function planFlows(plan: FloorPlan, index: PlanIndex = indexPlan(plan)): PlanFlow[] {
  const items = flowItems(plan)
  if (items.length === 0) return []
  const shapes = new Map<string, { floor: string; polygon: readonly Vec2[]; holes: readonly (readonly Vec2[])[]; size: number }>()
  for (const room of plan.rooms) {
    const shape = tryRoomShape(room, index)
    if (shape !== null) shapes.set(room.id, { floor: floorOf(room), polygon: shape.polygon, holes: shape.holes, size: Math.abs(area([...shape.polygon])) })
  }
  const floorOfWall = new Map(plan.walls.map((wall) => [wall.id, floorOf(wall)]))
  const openings = plan.openings.filter((opening) => opening.type !== 'window')
  return items.map((item) => {
    const floor = floorOf(item)
    const points = routeShaft(item)!.map(vec)
    const crossed = openings
      .filter((opening) => floorOfWall.get(opening.wall) === floor)
      .flatMap((opening) => {
        const span = openingAxisSpan(plan, opening)
        const leg = span === null ? -1 : passes(points, span)
        return leg < 0 ? [] : [{ id: opening.id, leg }]
      })
      .sort((a, b) => a.leg - b.leg)
    const rooms: string[] = []
    for (const point of points) {
      let found: string | null = null
      let size = Infinity
      for (const [id, shape] of shapes) {
        if (shape.floor !== floor || shape.size >= size || !pointInPolygon(point, shape.polygon, shape.holes)) continue
        found = id
        size = shape.size
      }
      if (found !== null && rooms.at(-1) !== found) rooms.push(found)
    }
    return { id: item.id, kind: flowKindOf(item.category)!, floor, points, doors: crossed.map((c) => c.id), rooms }
  })
}

/** The doors flows of more than one kind pass through, in the order the plan lists its openings. */
export function sharedFlowDoors(plan: FloorPlan, flows: readonly PlanFlow[] = planFlows(plan)): SharedFlowDoor[] {
  return plan.openings.flatMap((opening): SharedFlowDoor[] => {
    const through = flows.filter((flow) => flow.doors.includes(opening.id))
    if (new Set(through.map((flow) => flow.kind)).size < 2) return []
    return [{ door: opening.id, flows: through.map((flow) => ({ id: flow.id, kind: flow.kind })) }]
  })
}

/** A flow as a sentence names it: its kind and its name. */
export const flowSaid = (flow: { readonly id: string; readonly kind: string }): Said => said('issue.part.flow', { kind: name(flow.kind), flow: name(flow.id) })

/** One warning, `plan/flows-share-door`, for each door flows of different kinds pass through. */
export function flowIssues(plan: FloorPlan, index?: PlanIndex): Issue[] {
  if (flowItems(plan).length === 0) return []
  return sharedFlowDoors(plan, planFlows(plan, index)).map((shared) => {
    const sentence = said('issue.plan/flows-share-door', { door: name(shared.door), flows: joined(shared.flows.map(flowSaid), 'join.comma', 'join.and') })
    return withSaid({ entity: 'opening', id: shared.door, code: 'plan/flows-share-door', message: english(sentence), severity: 'warning' }, sentence)
  })
}
