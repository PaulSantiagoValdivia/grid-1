/**
 * ARE-105: how many places fit a room, counted by tiling its free floor with a module.
 *
 * The module is a box, `width` along a row and `depth` from one row to the next: the person's own,
 * or one of Grid's own (a place to pray, a seat in a row or on a pew, a desk with its chair) from
 * the tolerance table. The places face one way, toward a wall of the room or along a compass
 * bearing (the way a prayer hall faces), and the rows run square to it: the first against the
 * front of the room, its farthest point the way the places face, each one module deep, going back
 * until the room ends. In a row a place counts only where the whole module lies on the floor: the
 * row's free stretches are worked out exactly from the room's outline and holes, less the fixtures
 * standing on its floor and the columns, each taken off over the whole depth of the row, and each
 * stretch holds as many whole modules as its length allows.
 *
 * The rows are not shifted to fit one more and no aisle is left beyond what the module holds.
 * Furniture is not taken off: the count is of the floor as if cleared of it. A count of what fits
 * the floor as drawn, never how many people a room may hold.
 *
 * Pure: the survey in, counts out. Its words are the message files' `capacity.*`.
 */
import {
  bearingDirection,
  bearingOf,
  columnFootprint,
  columnsOnFloor,
  isRaised,
  itemFootprint,
  limit,
  planOrientation,
  signedArea,
  tolerance,
  type FloorPlan,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { planFixtures } from './fixtures'
import type { RoomEdge, SurveyRoom } from './survey'

/** Grid's own modules, by name; their sizes are in the tolerance table. */
export const CAPACITY_MODULES = ['prayer', 'seat', 'desk'] as const
export type CapacityModuleName = (typeof CAPACITY_MODULES)[number]

export interface CapacityModule {
  readonly width: number
  readonly depth: number
  /** Grid's named module, or null for the person's own width and depth. */
  readonly name: CapacityModuleName | null
}

/** One of Grid's own modules, its size read from the tolerance table when asked for. */
export function gridModule(name: CapacityModuleName): CapacityModule {
  if (name === 'prayer') return { width: limit('capacityPrayerWidth'), depth: limit('capacityPrayerDepth'), name }
  if (name === 'seat') return { width: limit('capacitySeatWidth'), depth: limit('capacitySeatDepth'), name }
  return { width: limit('capacityDeskWidth'), depth: limit('capacityDeskDepth'), name }
}

/** Which way the places face: toward a wall of the room, along a bearing, or toward its longest side. */
export type CapacityFacingAsk = { readonly wall: string } | { readonly bearing: number } | null

export interface CapacityFacing {
  /** The way the places face, a unit direction on the drawing. */
  readonly toward: Vec2
  /** Its compass bearing by the plan's north, else the top of the drawing. */
  readonly bearing: number
  readonly northStated: boolean
  /** The wall faced, when a side of the room was faced. */
  readonly wall: string | null
  readonly found: 'wall' | 'bearing' | 'longest'
}

export interface CapacityRow {
  /** 1 for the front row. */
  readonly row: number
  /** Its depth from the front, from and to, in metres. */
  readonly from: number
  readonly to: number
  readonly places: number
  /** How many free stretches it is cut into by the room's shape, its fixtures and columns. */
  readonly stretches: number
}

export interface Capacity {
  readonly room: string
  readonly module: CapacityModule
  readonly facing: CapacityFacing
  readonly places: number
  /** Only the rows that hold a place, front first. */
  readonly rows: readonly CapacityRow[]
  /** The room's floor as drawn, and that floor over the places (null with none). */
  readonly floor: number
  readonly perPlace: number | null
  /** The fixtures and columns that took a place's floor in some row, by id. */
  readonly clearOf: { readonly fixtures: readonly string[]; readonly columns: readonly string[] }
}

const outlineOf = (room: SurveyRoom): readonly RoomEdge[] => room.edges.slice(0, room.polygon.length)
const longestOf = (edges: readonly RoomEdge[]): RoomEdge | undefined => [...edges].sort((a, b) => b.length - a.length)[0]

/** The way out of the room across a side of it: the floor lies on the left of every side. */
function outward(edge: RoomEdge): Vec2 {
  const length = Math.hypot(edge.to.x - edge.from.x, edge.to.y - edge.from.y)
  return { x: (edge.to.y - edge.from.y) / length, y: -(edge.to.x - edge.from.x) / length }
}

/** The way the places face; null when the wall named is not one the room's outline lies on. */
export function capacityFacing(plan: FloorPlan, room: SurveyRoom, ask: CapacityFacingAsk): CapacityFacing | null {
  const orientation = planOrientation(plan)
  const north = orientation.north ?? (orientation.yAxis === 'down' ? 180 : 0)
  const said = (toward: Vec2, wall: string | null, found: CapacityFacing['found']): CapacityFacing => ({
    toward,
    bearing: bearingOf(toward, orientation, north) ?? 0,
    northStated: orientation.north !== null,
    wall,
    found,
  })
  if (ask !== null && 'bearing' in ask) return said(bearingDirection(plan, ask.bearing), null, 'bearing')
  const outline = outlineOf(room)
  const edge = longestOf(ask === null ? outline : outline.filter((e) => e.wall?.id === ask.wall))
  if (edge === undefined || edge.length < tolerance('noLength')) return null
  return said(outward(edge), edge.wall?.id ?? null, ask === null ? 'longest' : 'wall')
}

type Interval = readonly [number, number]
interface Frame {
  readonly u: (p: Vec2) => number
  readonly v: (p: Vec2) => number
}

/** The stretches across a row from `low` to `high` (along the facing) where the whole depth lies on the floor. */
function rowStretches(rings: readonly (readonly Vec2[])[], frame: Frame, low: number, high: number): Interval[] {
  const edges = rings.flatMap((ring) => ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    return { u0: frame.u(p), v0: frame.v(p), u1: frame.u(q), v1: frame.v(q) }
  }))
  // The row is cut at every corner inside it into slabs no corner lies within: in each the sides
  // crossing it are straight and never cross each other, so a stretch is free over the slab when
  // it is free at both its ends.
  const cuts = [low, high, ...edges.map((e) => e.v0).filter((v) => v > low && v < high)].sort((a, b) => a - b)
  let free: Interval[] | null = null
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i]!
    const b = cuts[i + 1]!
    if (b - a <= tolerance('joint')) continue
    const crossing = edges
      .filter((e) => Math.min(e.v0, e.v1) <= a + tolerance('joint') && Math.max(e.v0, e.v1) >= b - tolerance('joint') && Math.abs(e.v1 - e.v0) > tolerance('joint'))
      .map((e) => {
        const at = (v: number): number => e.u0 + ((e.u1 - e.u0) * (v - e.v0)) / (e.v1 - e.v0)
        return { a: at(a), b: at(b) }
      })
      .sort((x, y) => (x.a + x.b) - (y.a + y.b))
    const slab: Interval[] = []
    for (let k = 0; k + 1 < crossing.length; k += 2) {
      const from = Math.max(crossing[k]!.a, crossing[k]!.b)
      const to = Math.min(crossing[k + 1]!.a, crossing[k + 1]!.b)
      if (to > from) slab.push([from, to])
    }
    free = free === null ? slab : intersect(free, slab)
    if (free.length === 0) return []
  }
  return free ?? []
}

function intersect(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const out: Interval[] = []
  for (const [a0, a1] of a) for (const [b0, b1] of b) {
    const from = Math.max(a0, b0)
    const to = Math.min(a1, b1)
    if (to > from) out.push([from, to])
  }
  return out.sort((x, y) => x[0] - y[0])
}

/** What an obstacle takes across a row from `low` to `high`, or null when it stands outside the row. */
function blockedAcross(shape: readonly Vec2[], frame: Frame, low: number, high: number): Interval | null {
  const lo = low + tolerance('joint')
  const hi = high - tolerance('joint')
  const us: number[] = []
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length]!
    const pv = frame.v(p)
    const qv = frame.v(q)
    if (pv >= lo && pv <= hi) us.push(frame.u(p))
    for (const line of [lo, hi]) {
      if ((pv - line) * (qv - line) < 0) us.push(frame.u(p) + ((frame.u(q) - frame.u(p)) * (line - pv)) / (qv - pv))
    }
  })
  return us.length === 0 ? null : [Math.min(...us), Math.max(...us)]
}

/** The stretches less what the obstacles take, with the ids of the obstacles that took any. */
function lessBlocked(free: readonly Interval[], blocked: readonly { id: string; across: Interval }[], took: Set<string>): Interval[] {
  let out: Interval[] = [...free]
  for (const { id, across } of blocked) {
    const next: Interval[] = []
    for (const [from, to] of out) {
      if (across[1] <= from || across[0] >= to) {
        next.push([from, to])
        continue
      }
      took.add(id)
      if (across[0] > from) next.push([from, across[0]])
      if (across[1] < to) next.push([across[1], to])
    }
    out = next
  }
  return out
}

/** The obstacles on the room's floor: the fixtures standing on it and the columns, by id with their footprints. */
function obstaclesOf(plan: FloorPlan, room: SurveyRoom): { fixtures: { id: string; shape: Vec2[] }[]; columns: { id: string; shape: Vec2[] }[] } {
  const floor = room.facts.floor
  const items = new Map((plan.items ?? []).map((item) => [item.id, item]))
  const fixtures = planFixtures(plan, [floor]).rows
    .filter((row) => row.group === 'fixture' && !isRaised(items.get(row.id) ?? {}))
    .map((row) => ({ id: row.id, shape: itemFootprint({ id: row.id, kind: row.kind, at: [row.at[0], row.at[1]], size: [row.size[0], row.size[1]], height: row.height, turn: row.turn }) }))
  const columns = columnsOnFloor(plan, floor).map((column) => ({ id: column.id, shape: columnFootprint(column) }))
  return { fixtures, columns }
}

/** How many of the module fit the room's free floor, row by row, facing the way given. */
export function roomCapacity(plan: FloorPlan, room: SurveyRoom, module: CapacityModule, facing: CapacityFacing): Capacity {
  const f = facing.toward
  const r = { x: f.y, y: -f.x }
  const frame: Frame = { u: (p) => p.x * r.x + p.y * r.y, v: (p) => p.x * f.x + p.y * f.y }
  const rings = [room.polygon, ...room.holes]
  const vs = room.polygon.map(frame.v)
  const front = Math.max(...vs)
  const back = Math.min(...vs)
  const obstacles = obstaclesOf(plan, room)
  const all = [...obstacles.fixtures, ...obstacles.columns]
  const took = new Set<string>()
  const rows: CapacityRow[] = []
  const slack = tolerance('joint')
  for (let k = 0; front - (k + 1) * module.depth >= back - slack; k++) {
    const high = front - k * module.depth
    const low = high - module.depth
    const blocked = all.flatMap((o) => {
      const across = blockedAcross(o.shape, frame, low, high)
      return across === null ? [] : [{ id: o.id, across }]
    })
    const stretches = lessBlocked(rowStretches(rings, frame, low, high), blocked, took)
    const places = stretches.reduce((n, [from, to]) => n + Math.floor((to - from + slack) / module.width), 0)
    if (places > 0) rows.push({ row: k + 1, from: k * module.depth, to: (k + 1) * module.depth, places, stretches: stretches.length })
  }
  const floor = Math.abs(signedArea(room.polygon)) - room.holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0)
  const places = rows.reduce((n, row) => n + row.places, 0)
  return {
    room: room.facts.id,
    module,
    facing,
    places,
    rows,
    floor,
    perPlace: places === 0 ? null : floor / places,
    clearOf: {
      fixtures: obstacles.fixtures.filter((o) => took.has(o.id)).map((o) => o.id),
      columns: obstacles.columns.filter((o) => took.has(o.id)).map((o) => o.id),
    },
  }
}
