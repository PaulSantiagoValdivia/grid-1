/**
 * ARE-89: the site's vehicle lanes measured: each lane's length along its centre line, its area,
 * and how many vehicles of a length it holds nose to tail with a gap between them; the markings'
 * lengths; and the way a vehicle drives from one lane to another along the lanes, keeping to the
 * direction of each one-way lane.
 *
 * Lanes join where one lane's end lies on another lane's centre line, or near another lane's end,
 * within half the wider lane's width. The vehicle length and gap are the call's, else the lane's
 * own vehicle, else Grid's own (`laneVehicleLength`, `laneVehicleGap`), and each figure says which.
 * Grid's own figures, no figure of a code.
 *
 * Pure: a plan in, plain data out.
 */
import type { LaneDirection, SiteThing } from '../types/floorplan'
import { SITE_THING_WORDS } from './plot'
import type { FloorPlan } from './plan'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** Where a figure a lane is counted by comes from: the call, the lane itself, or Grid's own. */
export type LaneFigureFrom = 'asked' | 'lane' | 'grid'

/** One lane measured. */
export interface LaneFigure {
  readonly id: string
  readonly label: string
  /** As stated; a lane that states none is two-way, and `directionStated` is false. */
  readonly direction: LaneDirection
  readonly directionStated: boolean
  /** Along its centre line, m. */
  readonly length: number
  readonly width: number
  /** Its length times its width, m². */
  readonly area: number
  /** The vehicle length it is counted by, m, and where it comes from. */
  readonly vehicle: number
  readonly vehicleFrom: LaneFigureFrom
  /** The gap between queued vehicles, m, and where it comes from. */
  readonly gap: number
  readonly gapFrom: 'asked' | 'grid'
  /** How many vehicles it holds nose to tail. */
  readonly holds: number
  /** The length the queue of `holds` vehicles takes, m. */
  readonly queue: number
  /** What is left of the lane past the queue, m. */
  readonly spare: number
}

/** One marking measured. */
export interface MarkingFigure {
  readonly id: string
  readonly label: string
  readonly length: number
}

export interface LaneMeasures {
  readonly lanes: readonly LaneFigure[]
  readonly markings: readonly MarkingFigure[]
  /** The lanes' lengths, m, and the vehicles they hold, in all. */
  readonly length: number
  readonly holds: number
}

/** What a lane's capacity is asked by: the vehicle length and the gap, each optional. */
export interface LaneAsk {
  readonly vehicle?: number
  readonly gap?: number
}

const pointsOf = (thing: SiteThing): Vec2[] => (thing.points ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x, y]) => ({ x, y }))
const lineLength = (points: readonly Vec2[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)
const labelOf = (thing: SiteThing): string => thing.label ?? SITE_THING_WORDS[thing.kind][0]

/** The lanes a plan's site holds that can be measured: a centre line of two points or more and a width. */
function sitesLanes(plan: Pick<FloorPlan, 'site'>): { thing: SiteThing; points: Vec2[] }[] {
  return (plan.site?.things ?? []).flatMap((thing) => {
    if (thing.kind !== 'lane' || thing.width === undefined) return []
    const points = pointsOf(thing)
    return points.length >= 2 && lineLength(points) > tolerance('noLength') ? [{ thing, points }] : []
  })
}

/**
 * How many vehicles `vehicle` long fit nose to tail in `length` with `gap` between each two:
 * n vehicles take n × vehicle + (n − 1) × gap.
 */
export function vehiclesHeld(length: number, vehicle: number, gap: number): number {
  if (!(vehicle > 0) || !(gap >= 0) || !(length >= vehicle)) return 0
  return Math.floor((length + gap + tolerance('noLength')) / (vehicle + gap))
}

/** Every lane's length and capacity, the markings' lengths, and the totals. */
export function laneMeasures(plan: Pick<FloorPlan, 'site'>, ask: LaneAsk = {}): LaneMeasures {
  const gap = ask.gap ?? limit('laneVehicleGap')
  const gapFrom = ask.gap === undefined ? 'grid' : 'asked'
  const lanes = sitesLanes(plan).map(({ thing, points }): LaneFigure => {
    const length = lineLength(points)
    const width = thing.width!
    const vehicle = ask.vehicle ?? thing.vehicle ?? limit('laneVehicleLength')
    const vehicleFrom: LaneFigureFrom = ask.vehicle !== undefined ? 'asked' : thing.vehicle !== undefined ? 'lane' : 'grid'
    const holds = vehiclesHeld(length, vehicle, gap)
    const queue = holds === 0 ? 0 : holds * vehicle + (holds - 1) * gap
    return {
      id: thing.id,
      label: labelOf(thing),
      direction: thing.direction ?? 'two-way',
      directionStated: thing.direction !== undefined,
      length,
      width,
      area: length * width,
      vehicle,
      vehicleFrom,
      gap,
      gapFrom,
      holds,
      queue,
      spare: Math.max(0, length - queue),
    }
  })
  const markings = (plan.site?.things ?? []).flatMap((thing): MarkingFigure[] => {
    if (thing.kind !== 'marking') return []
    const points = pointsOf(thing)
    return points.length >= 2 ? [{ id: thing.id, label: labelOf(thing), length: lineLength(points) }] : []
  })
  return { lanes, markings, length: lanes.reduce((sum, l) => sum + l.length, 0), holds: lanes.reduce((sum, l) => sum + l.holds, 0) }
}

/** The way driven from one lane to another. */
export interface LaneRoute {
  readonly from: string
  readonly to: string
  /** Whether a way was found that keeps to every one-way lane. */
  readonly found: boolean
  /** Its length along the lanes' centre lines and across their joins, m; null when none was found. */
  readonly length: number | null
  /** The lanes driven along, in order, each once for each time it is entered. */
  readonly lanes: readonly string[]
}

/** The nearest point of a polyline to `p`: its distance and its station (the length along the line to it). */
function nearestOn(points: readonly Vec2[], p: Vec2): { distance: number; station: number } {
  let best = { distance: Infinity, station: 0 }
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len)))
    const distance = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
    if (distance < best.distance) best = { distance, station: along + t * len }
    along += len
  }
  return best
}

/**
 * The shortest way a vehicle drives from lane `from` to lane `to` along the lanes: from the start
 * of `from` (its first point) to the end of `to` (its last point), along a two-way lane either way
 * and along a one-way lane only from its first point to its last.
 * Throws a `RangeError` naming a lane that is not one of the site's lanes.
 */
export function laneRoute(plan: Pick<FloorPlan, 'site'>, from: string, to: string): LaneRoute {
  const lanes = sitesLanes(plan).map(({ thing, points }) => ({ id: thing.id, points, length: lineLength(points), half: thing.width! / 2, oneWay: thing.direction === 'one-way' }))
  const index = new Map(lanes.map((lane, i) => [lane.id, i]))
  for (const id of [from, to]) if (!index.has(id)) throw new RangeError(id)

  // Each lane's stations: its two ends and where another lane's end joins it.
  const stations = lanes.map((lane) => new Set<number>([0, lane.length]))
  const joins: { a: [number, number]; b: [number, number]; length: number }[] = []
  lanes.forEach((lane, i) => {
    for (const end of [0, lane.length]) {
      const p = end === 0 ? lane.points[0]! : lane.points.at(-1)!
      lanes.forEach((other, j) => {
        if (j === i) return
        const near = nearestOn(other.points, p)
        if (near.distance > Math.max(lane.half, other.half) + tolerance('noLength')) return
        stations[j]!.add(near.station)
        joins.push({ a: [i, end], b: [j, near.station], length: near.distance })
      })
    }
  })

  const key = (lane: number, station: number): string => `${lane}:${station}`
  const edges = new Map<string, { to: string; length: number; lane: number }[]>()
  const link = (a: string, b: string, length: number, lane: number): void => {
    edges.set(a, [...(edges.get(a) ?? []), { to: b, length, lane }])
  }
  lanes.forEach((lane, i) => {
    const sorted = [...stations[i]!].sort((a, b) => a - b)
    for (let k = 1; k < sorted.length; k++) {
      const a = key(i, sorted[k - 1]!)
      const b = key(i, sorted[k]!)
      const length = sorted[k]! - sorted[k - 1]!
      link(a, b, length, i)
      if (!lane.oneWay) link(b, a, length, i)
    }
  })
  for (const join of joins) {
    const a = key(...join.a)
    const b = key(...join.b)
    link(a, b, join.length, -1)
    link(b, a, join.length, -1)
  }

  const f = index.get(from)!
  const t = index.get(to)!
  // A lane to itself is driven along its whole length.
  if (f === t) return { from, to, found: true, length: lanes[f]!.length, lanes: [from] }
  const starts = [key(f, 0)]
  const ends = new Set([key(t, lanes[t]!.length)])

  // Dijkstra over a small graph: the lanes' stations.
  const dist = new Map<string, number>(starts.map((s) => [s, 0]))
  const back = new Map<string, { from: string; lane: number }>()
  const done = new Set<string>()
  for (;;) {
    let current: string | null = null
    for (const [node, d] of dist) if (!done.has(node) && (current === null || d < dist.get(current)!)) current = node
    if (current === null) break
    done.add(current)
    if (ends.has(current)) break
    for (const edge of edges.get(current) ?? []) {
      const d = dist.get(current)! + edge.length
      if (d < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, d)
        back.set(edge.to, { from: current, lane: edge.lane })
      }
    }
  }
  const reached = [...ends].filter((e) => done.has(e) && dist.has(e)).sort((a, b) => dist.get(a)! - dist.get(b)!)[0]
  if (reached === undefined) return { from, to, found: false, length: null, lanes: [] }
  const order: number[] = []
  for (let node = reached; back.has(node); node = back.get(node)!.from) {
    const lane = back.get(node)!.lane
    if (lane >= 0 && order[0] !== lane) order.unshift(lane)
  }
  return { from, to, found: true, length: dist.get(reached)!, lanes: order.map((i) => lanes[i]!.id) }
}
