/**
 * ARE-99: a route walked on the free floor of one floor, door to door, with the line it takes.
 *
 * The room-to-room route (`walked.ts`) walks each room's outline from doorway to doorway and
 * passes over everything standing on the floor. This walk keeps to the floor that is free:
 *
 * - the floor is the floor's rooms, those joined by an open side walked as one (a zone), so a
 *   line may cross an open side anywhere along it;
 * - the fixtures that take floor (racks, counters, beds), the columns and every wall standing in
 *   a room without dividing it are in the way, each grown by half the body's width so the line
 *   keeps that far from them; a wall across a room is crossed only by its own doorways;
 * - a doorway is crossed at its middle, face to face through its wall, as every route is;
 * - the line is the shortest that keeps to the free floor, found by one search over the whole
 *   floor (Dijkstra over the corners it can turn at and the doorways' middles, the lines of sight
 *   worked out only from the points the search takes), so of many ends (every way out) the
 *   nearest by the walk is the one found, never the one with the fewest rooms.
 *
 * Every doorway crossed is listed with its sill and any change of floor level; with a step limit
 * a doorway whose step is higher is not used and is named. Pure: a survey in, numbers out.
 */
import {
  cross,
  dot,
  openingPoint,
  planForFloor,
  planSteps,
  pointInPolygon,
  poleOfInaccessibility,
  sub,
  limit,
  tolerance,
  wallSegments,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { convexHull } from '@ongrid/floorplan/geometry/polygons'
import { OUTSIDE, wayGraph } from './measure'
import type { Survey, SurveyRoom } from './survey'
import { fixturesOf } from './use'
import { crossingOf } from './walked'

type Ring = readonly Vec2[]

const far = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y)
const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Where a free-floor walk starts or ends. */
export type WalkEnd =
  | { readonly room: string }
  | { readonly via: string }
  | { readonly point: Vec2 }
  | { readonly outside: true }

/** A doorway crossed on the way, in order. */
export interface WalkDoorway {
  readonly via: string
  readonly type: 'door' | 'window' | 'opening' | 'open side'
  /** The hole's width; null for an open side. */
  readonly width: number | null
  readonly from: string
  readonly into: string
}

/** A step on the way: a door's sill, or a change of floor level between two rooms. */
export interface WalkStep {
  readonly at: string
  readonly kind: 'sill' | 'level'
  readonly height: number
  /** Up or down going along the way; null for a sill, which is both. */
  readonly up: boolean | null
}

/** A doorway the walk did not use, and why. */
export interface UnusedDoorway {
  readonly via: string
  readonly why: 'step' | 'narrow' | 'blocked'
  /** The step's height for `step`, the hole's width for `narrow`. */
  readonly figure?: number
  /** The fixtures standing in it, for `blocked`. */
  readonly by?: readonly string[]
}

export interface FreeWalk {
  readonly floor: string
  /** Where it starts and ends on the drawing, and what each end is. */
  readonly from: { readonly point: Vec2; readonly at: string }
  readonly to: { readonly point: Vec2; readonly at: string }
  /** For a walk to outside: the way out it takes. */
  readonly exit?: string
  /** In metres, the whole way. */
  readonly length: number
  /** The line walked, start to end, every corner it turns at. */
  readonly path: readonly Vec2[]
  /** Each room's share, in order of walking; the holes through walls are in `through`. */
  readonly legs: readonly { readonly room: string; readonly length: number }[]
  readonly through: number
  readonly doorways: readonly WalkDoorway[]
  readonly steps: readonly WalkStep[]
  /** The fixtures, columns and walls it turns round, by id, in order. */
  readonly around: readonly string[]
  /** The other ends it was asked for (every other way out), each with its own shortest walk; null when none reaches it. */
  readonly others: readonly { readonly at: string; readonly length: number | null }[]
  readonly unused: readonly UnusedDoorway[]
  /** Half the body's width the line keeps from what is in the way. */
  readonly clearance: number
}

export type FreeWalkAnswer =
  | { readonly walk: FreeWalk; readonly refused: null }
  | { readonly walk: null; readonly refused: FreeWalkRefusal }

/** Why there is no walk. */
export type FreeWalkRefusal =
  | { readonly why: 'unknown'; readonly id: string }
  | { readonly why: 'other floor'; readonly id: string; readonly floor: string }
  | { readonly why: 'off the floor'; readonly point: Vec2 }
  | { readonly why: 'in the way'; readonly point: Vec2; readonly by: readonly string[] }
  | { readonly why: 'no way out'; readonly floor: string }
  | { readonly why: 'no way'; readonly unused: readonly UnusedDoorway[] }

export interface FreeWalkOptions {
  /** The body's width, in metres: the line keeps half of it from what is in the way. Grid's own `passableWidth` when left out. */
  readonly width?: number
  /** The highest step the body climbs, in metres: a doorway with a higher step is not used. Every step is used when left out. */
  readonly stepLimit?: number
  /** The floor the walk is on, when it starts from a point. */
  readonly floor?: string
}

// ---------------------------------------------------------------------------------------------
// The free floor

interface Box {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function boxOf(points: readonly Vec2[]): Box {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

const overlaps = (a: Box, b: Box): boolean => a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY

interface Edge {
  readonly a: Vec2
  readonly b: Vec2
  readonly box: Box
}

/** Something in the way: its outline grown by the clearance, convex, counter-clockwise. */
interface Block {
  readonly id: string
  readonly ring: Ring
  readonly box: Box
}

interface Zone {
  readonly rooms: readonly SurveyRoom[]
  readonly boxes: readonly Box[]
  /** The sides of the rooms' outlines a line may not cross: every side but the open sides joined in the zone. */
  readonly edges: readonly Edge[]
  readonly blocks: readonly Block[]
}

/** A point the search can stand at. */
interface Node {
  readonly p: Vec2
  /** The zone it is on, or null for a point in a doorway's hole. */
  readonly zone: number | null
  /** The block whose corner it is. */
  readonly block?: string
}

interface Link {
  readonly to: number
  readonly length: number
  /** The doorway the link passes through. */
  readonly via: string
}

/**
 * A convex outline grown by `by` on every side, its corners mitred: a box grows into a box `by`
 * wider each way. A curved fixture is taken by its hull.
 */
function grown(outline: Ring, by: number): Ring {
  const hull = convexHull(outline)
  if (hull.length < 3 || by <= 0) return hull
  const out: Vec2[] = []
  for (let i = 0; i < hull.length; i++) {
    const prev = hull[(i + hull.length - 1) % hull.length]!
    const at = hull[i]!
    const next = hull[(i + 1) % hull.length]!
    const normal = (a: Vec2, b: Vec2): Vec2 => {
      const d = sub(b, a)
      const l = Math.hypot(d.x, d.y)
      return l === 0 ? { x: 0, y: 0 } : { x: d.y / l, y: -d.x / l }
    }
    const n1 = normal(prev, at)
    const n2 = normal(at, next)
    const k = 1 + dot(n1, n2)
    if (k < tolerance('noLength')) {
      out.push({ x: at.x + n1.x * by, y: at.y + n1.y * by })
      continue
    }
    out.push({ x: at.x + ((n1.x + n2.x) / k) * by, y: at.y + ((n1.y + n2.y) / k) * by })
  }
  return out
}

/** Whether segment a-b crosses segment c-d away from their ends. */
function crossesProperly(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const eps = tolerance('noLength')
  const o1 = cross(sub(b, a), sub(c, a))
  const o2 = cross(sub(b, a), sub(d, a))
  const o3 = cross(sub(d, c), sub(a, c))
  const o4 = cross(sub(d, c), sub(b, c))
  return ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
}

function nearRing(p: Vec2, ring: Ring, near: number): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const ab = sub(ring[(i + 1) % ring.length]!, a)
    const span = dot(ab, ab)
    const t = span === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / span))
    if (far(p, { x: a.x + ab.x * t, y: a.y + ab.y * t }) < near) return true
  }
  return false
}

/** The corners of a room's outline and holes that point into its floor: a shortest line turns at them. */
function turningCorners(room: SurveyRoom): Vec2[] {
  const out: Vec2[] = []
  for (const ring of [room.polygon, ...room.holes]) {
    for (let i = 0; i < ring.length; i++) {
      const prev = ring[(i + ring.length - 1) % ring.length]!
      const at = ring[i]!
      const next = ring[(i + 1) % ring.length]!
      if (cross(sub(at, prev), sub(next, at)) < -tolerance('noLength')) out.push(at)
    }
  }
  return out
}

/** The rooms of a floor a walk can cross: drawn, neither a zone of another room nor a void. */
function walkableRooms(survey: Survey, floor: string): SurveyRoom[] {
  return survey.rooms.filter((r) => r.facts.floor === floor && r.polygon.length >= 3 && r.facts.zoneOf === undefined && r.facts.void !== true)
}

/** The free floor of one floor, its doorways and the steps at them. */
class FreeFloor {
  readonly zones: Zone[] = []
  readonly zoneOfRoom = new Map<string, number>()
  readonly nodes: Node[] = []
  readonly links = new Map<number, Link[]>()
  readonly byZone: number[][] = []
  /** Each doorway's point in its hole (its gate) and the two sides, by via. */
  readonly gates = new Map<string, { gate: number; sides: Map<string, number>; outside: number | null }>()
  readonly unused: UnusedDoorway[] = []
  readonly doorwayOf = new Map<string, Omit<WalkDoorway, 'from' | 'into'>>()
  readonly stepsAt = new Map<string, { sill: number; level: { upper: string; lower: string; rise: number } | null }>()
  /** The open sides joined in each zone, by the two rooms they join. */
  readonly openSides = new Map<string, string>()

  constructor(
    readonly survey: Survey,
    readonly floor: string,
    readonly clearance: number,
    readonly stepLimit: number | null,
  ) {
    const rooms = walkableRooms(survey, floor)
    const graph = wayGraph(survey, floor)
    const steps = planSteps(planForFloor(survey.plan, floor))
    const same = tolerance('sameFloorLevel')
    const openingById = new Map(survey.plan.openings.map((o) => [o.id, o] as const))
    const wallById = new Map(survey.plan.walls.map((w) => [w.id, w] as const))
    const isDoorway = (via: string): boolean => {
      const opening = openingById.get(via)
      return opening !== undefined && wallById.get(opening.wall)?.virtual !== true
    }
    const stepOf = (via: string, a: string, b: string): { upper: string; lower: string; rise: number } | null => {
      const s = steps.find((x) => (x.openingId ?? x.wallId) === via && [x.upper, x.lower].includes(a) && (b === OUTSIDE || [x.upper, x.lower].includes(b)))
      return s === undefined ? null : { upper: s.upper, lower: s.lower, rise: s.rise }
    }
    const tooHigh = (via: string, a: string, b: string): number | null => {
      if (this.stepLimit === null) return null
      const sill = openingById.get(via)?.sill ?? 0
      const level = stepOf(via, a, b)?.rise ?? 0
      const height = Math.max(sill > same ? sill : 0, level)
      return height > this.stepLimit + tolerance('joint') ? height : null
    }

    // The zones: rooms joined by open sides, unless the step there is too high.
    const parent = new Map(rooms.map((r) => [r.facts.id, r.facts.id] as const))
    const find = (id: string): string => {
      let at = id
      while (parent.get(at) !== at) at = parent.get(at)!
      return at
    }
    const joined = new Set<string>()
    for (const [room, ways] of graph.next) {
      for (const w of ways) {
        if (w.room === OUTSIDE || isDoorway(w.via) || !parent.has(room) || !parent.has(w.room)) continue
        const high = tooHigh(w.via, room, w.room)
        if (high !== null) {
          if (!this.unused.some((u) => u.via === w.via)) this.unused.push({ via: w.via, why: 'step', figure: high })
          continue
        }
        joined.add(w.via)
        this.openSides.set(`${room}\u0000${w.room}`, w.via)
        const level = stepOf(w.via, room, w.room)
        this.stepsAt.set(w.via, { sill: 0, level })
        this.doorwayOf.set(w.via, { via: w.via, type: 'open side', width: null })
        parent.set(find(room), find(w.room))
      }
    }
    const groups = new Map<string, SurveyRoom[]>()
    for (const r of rooms) {
      const root = find(r.facts.id)
      groups.set(root, [...(groups.get(root) ?? []), r])
    }
    const obstacles = fixturesOf(survey).obstacles(floor)
    const storeyWalls = planForFloor(survey.plan, floor).walls
    for (const members of groups.values()) {
      const index = this.zones.length
      const boxes = members.map((r) => boxOf(r.polygon))
      const zoneBox = boxOf(boxes.flatMap((b) => [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }]))
      const edges: Edge[] = []
      for (const r of members) {
        for (const e of r.edges) {
          if (e.wall !== null && joined.has(e.wall.id)) continue
          edges.push({ a: e.from, b: e.to, box: boxOf([e.from, e.to]) })
        }
      }
      const onFloor = (p: Vec2): boolean => members.some((r, i) => p.x >= boxes[i]!.minX && p.x <= boxes[i]!.maxX && p.y >= boxes[i]!.minY && p.y <= boxes[i]!.maxY && pointInPolygon(p, r.polygon, r.holes))
      const blocks: Block[] = []
      for (const o of obstacles) {
        const ring = grown(o.outline, clearance)
        const box = boxOf(ring)
        if (overlaps(box, zoneBox)) blocks.push({ id: o.id, ring, box })
      }
      // A wall standing in the zone's floor, not on its outline: in the way, cut round its own
      // openings, so a door in it is walked through.
      for (const wall of storeyWalls) {
        if (wall.virtual === true) continue
        const pieces = wallSegments(wall)
        const stands = pieces.some((s) => [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => {
          const p = { x: s.start.x + s.dir.x * s.length * t, y: s.start.y + s.dir.y * s.length * t }
          return onFloor(p) && !members.some((r) => nearRing(p, r.polygon, wall.thickness / 2 - tolerance('joint')) || r.holes.some((h) => nearRing(p, h, wall.thickness / 2 - tolerance('joint'))))
        }))
        if (!stands) continue
        const holes = survey.plan.openings.filter((o) => o.wall === wall.id).map((o) => [o.offset, o.offset + o.width] as const).sort((a, b) => a[0] - b[0])
        const total = pieces.reduce((sum, s) => sum + s.length, 0)
        let at = 0
        const spans: [number, number][] = []
        for (const [a, b] of holes) {
          if (a > at) spans.push([at, a])
          at = Math.max(at, b)
        }
        if (at < total) spans.push([at, total])
        const half = wall.thickness / 2
        for (const s of pieces) {
          for (const [a, b] of spans) {
            const lo = Math.max(a, s.from)
            const hi = Math.min(b, s.to)
            if (hi - lo < tolerance('noLength')) continue
            // A wall's own ends reach half its thickness on, into what it meets, so no hair of floor
            // is left between it and the wall it stands against; a cut at an opening does not.
            const k = s.length / Math.max(s.to - s.from, tolerance('noLength'))
            const u0 = (lo - s.from) * k - (lo <= tolerance('joint') ? half : 0)
            const u1 = (hi - s.from) * k + (hi >= total - tolerance('joint') ? half : 0)
            const at0 = { x: s.start.x + s.dir.x * u0, y: s.start.y + s.dir.y * u0 }
            const at1 = { x: s.start.x + s.dir.x * u1, y: s.start.y + s.dir.y * u1 }
            const n = s.normal
            const outline = [
              { x: at0.x - n.x * half, y: at0.y - n.y * half },
              { x: at1.x - n.x * half, y: at1.y - n.y * half },
              { x: at1.x + n.x * half, y: at1.y + n.y * half },
              { x: at0.x + n.x * half, y: at0.y + n.y * half },
            ]
            const ring = grown(outline, clearance)
            blocks.push({ id: wall.id, ring, box: boxOf(ring) })
          }
        }
      }
      this.zones.push({ rooms: members, boxes, edges, blocks })
      this.byZone.push([])
      for (const r of members) this.zoneOfRoom.set(r.facts.id, index)
      // The corners a line can turn at: the rooms' inside corners and the corners of what is in the way.
      for (const r of members) for (const p of turningCorners(r)) if (this.inside(index, p).length === 0) this.add({ p, zone: index })
      // A corner of one block that touches another is on a seam or along the side of the two: no
      // shortest line turns there, so it is left out, which keeps a floor of racks in rows quick.
      for (const block of blocks) for (const p of block.ring) if (this.onFloor(index, p) && !this.touches(index, p, block)) this.add({ p, zone: index, block: block.id })
    }

    // The doorways: a point on each side and one in the hole, joined face to face.
    const blockedBy = new Map(graph.blocked.map((b) => [b.opening, b.by] as const))
    for (const b of graph.blocked) if (!this.unused.some((u) => u.via === b.opening)) this.unused.push({ via: b.opening, why: 'blocked', by: b.by })
    const seen = new Set<string>()
    for (const [room, ways] of graph.next) {
      for (const w of ways) {
        if (!isDoorway(w.via) && w.room !== OUTSIDE) continue
        const key = w.room === OUTSIDE ? `${w.via}\u0000${room}` : w.via
        if (seen.has(key) || blockedBy.has(w.via)) continue
        seen.add(key)
        const high = tooHigh(w.via, room, w.room)
        if (high !== null) {
          if (!this.unused.some((u) => u.via === w.via)) this.unused.push({ via: w.via, why: 'step', figure: high })
          continue
        }
        const opening = openingById.get(w.via)
        if (opening !== undefined && opening.width + tolerance('joint') < 2 * clearance) {
          if (!this.unused.some((u) => u.via === w.via)) this.unused.push({ via: w.via, why: 'narrow', figure: opening.width })
          continue
        }
        const a = survey.byId.get(room)
        if (a === undefined || !this.zoneOfRoom.has(room)) continue
        const b = w.room === OUTSIDE ? null : (survey.byId.get(w.room) ?? null)
        if (b !== null && !this.zoneOfRoom.has(b.facts.id)) continue
        const mine = crossingOf(survey, a, w.via, b)
        if (mine === null) continue
        const theirs = b === null ? null : crossingOf(survey, b, w.via, a)
        if (b !== null && theirs === null) continue
        const sideA = this.add({ p: mine.near, zone: this.zoneOfRoom.get(room)! })
        const other = theirs === null ? mine.far : theirs.near
        const gate = this.add({ p: mid(mine.near, other), zone: null })
        this.connect(sideA, gate, w.via)
        const sides = new Map([[room, sideA]])
        let outside: number | null = null
        if (b !== null) {
          const sideB = this.add({ p: other, zone: this.zoneOfRoom.get(b.facts.id)! })
          this.connect(gate, sideB, w.via)
          sides.set(b.facts.id, sideB)
        } else if (isDoorway(w.via)) {
          outside = this.add({ p: other, zone: null })
          this.connect(gate, outside, w.via)
        } else {
          // An open side to the outside: walked out of anywhere along it, its middle taken.
          outside = sideA
        }
        const kept = this.gates.get(w.via)
        if (kept === undefined || kept.outside === null) this.gates.set(w.via, { gate, sides, outside })
        this.doorwayOf.set(w.via, { via: w.via, type: opening === undefined ? 'open side' : opening.type, width: opening?.width ?? null })
        this.stepsAt.set(w.via, { sill: opening?.sill ?? 0, level: stepOf(w.via, room, w.room) })
      }
    }
  }

  add(node: Node): number {
    this.nodes.push(node)
    const i = this.nodes.length - 1
    if (node.zone !== null) this.byZone[node.zone]!.push(i)
    return i
  }

  connect(a: number, b: number, via: string): void {
    const length = far(this.nodes[a]!.p, this.nodes[b]!.p)
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const list = this.links.get(x) ?? []
      list.push({ to: y, length, via })
      this.links.set(x, list)
    }
  }

  /** Whether a point is on the zone's floor. */
  onFloor(zone: number, p: Vec2): boolean {
    const z = this.zones[zone]!
    return z.rooms.some((r, i) => {
      const b = z.boxes[i]!
      const hair = tolerance('joint')
      if (p.x < b.minX - hair || p.x > b.maxX + hair || p.y < b.minY - hair || p.y > b.maxY + hair) return false
      return pointInPolygon(p, r.polygon, r.holes) || nearRing(p, r.polygon, hair) || r.holes.some((h) => nearRing(p, h, hair))
    })
  }

  /** The blocks a point stands strictly inside. */
  inside(zone: number, p: Vec2): string[] {
    const out: string[] = []
    for (const b of this.zones[zone]!.blocks) {
      if (p.x <= b.box.minX || p.x >= b.box.maxX || p.y <= b.box.minY || p.y >= b.box.maxY) continue
      if (pointInPolygon(p, b.ring) && !nearRing(p, b.ring, tolerance('walkProbe') / 2)) out.push(b.id)
    }
    return out
  }

  /** Whether a point is in or within a probe's step of a block other than `self`. */
  touches(zone: number, p: Vec2, self: Block): boolean {
    const probe = tolerance('walkProbe')
    for (const b of this.zones[zone]!.blocks) {
      if (b === self || p.x < b.box.minX - probe || p.x > b.box.maxX + probe || p.y < b.box.minY - probe || p.y > b.box.maxY + probe) continue
      if (pointInPolygon(p, b.ring) || nearRing(p, b.ring, probe)) return true
    }
    return false
  }

  /** Whether the straight line a-b keeps to the free floor of a zone. */
  sees(zone: number, a: Vec2, b: Vec2): boolean {
    const z = this.zones[zone]!
    const box = boxOf([a, b])
    for (const e of z.edges) if (overlaps(box, e.box) && crossesProperly(a, b, e.a, e.b)) return false
    // A line that crosses no side of a block is in it only where it passes one of its corners
    // (corner to corner across it, or into a seam where two blocks meet) or starts or ends on its
    // side: those blocks are probed.
    const touched: Block[] = []
    const probe = tolerance('walkProbe')
    for (const block of z.blocks) {
      if (!overlaps(box, block.box)) continue
      const ring = block.ring
      for (let i = 0; i < ring.length; i++) if (crossesProperly(a, b, ring[i]!, ring[(i + 1) % ring.length]!)) return false
      if (ring.some((c) => nearRing(c, [a, b], probe)) || nearRing(a, ring, probe) || nearRing(b, ring, probe)) touched.push(block)
    }
    const d = sub(b, a)
    const l = Math.hypot(d.x, d.y)
    if (l < tolerance('noLength')) return true
    const n = { x: -d.y / l, y: d.x / l }
    const samples = Math.max(3, Math.ceil(l / tolerance('walkSampleStep')))
    for (let i = 1; i <= samples; i++) {
      const t = i / (samples + 1)
      const p = { x: a.x + d.x * t, y: a.y + d.y * t }
      if (!this.onFloor(zone, p)) return false
      // Through a block, or along the seam where two blocks meet: in the way on both sides.
      const left = { x: p.x + n.x * probe, y: p.y + n.y * probe }
      const right = { x: p.x - n.x * probe, y: p.y - n.y * probe }
      const blocked = (q: Vec2): boolean => touched.some((k) => q.x > k.box.minX && q.x < k.box.maxX && q.y > k.box.minY && q.y < k.box.maxY && pointInPolygon(q, k.ring))
      if (touched.length > 0 && blocked(left) && blocked(right)) return false
    }
    return true
  }

  /** The zone a point is on, or null. */
  zoneAt(p: Vec2): number | null {
    for (let i = 0; i < this.zones.length; i++) if (this.onFloor(i, p)) return i
    return null
  }

  /** A room's middle on its free floor: the centre of the widest circle clear of what is in the way. */
  middle(room: SurveyRoom): Vec2 {
    const zone = this.zoneOfRoom.get(room.facts.id)!
    const rings = this.zones[zone]!.blocks.filter((b) => overlaps(b.box, boxOf(room.polygon))).map((b) => [...b.ring].reverse())
    return poleOfInaccessibility(room.polygon, undefined, [...room.holes, ...rings]).point
  }
}

// ---------------------------------------------------------------------------------------------
// The search

/** A small binary heap of node indices by their distance. */
class Heap {
  private readonly items: { node: number; d: number }[] = []
  get size(): number {
    return this.items.length
  }
  push(node: number, d: number): void {
    const items = this.items
    items.push({ node, d })
    let i = items.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (items[up]!.d <= items[i]!.d) break
      ;[items[up], items[i]] = [items[i]!, items[up]!]
      i = up
    }
  }
  pop(): { node: number; d: number } {
    const items = this.items
    const top = items[0]!
    const last = items.pop()!
    if (items.length > 0) {
      items[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < items.length && items[l]!.d < items[m]!.d) m = l
        if (r < items.length && items[r]!.d < items[m]!.d) m = r
        if (m === i) break
        ;[items[m], items[i]] = [items[i]!, items[m]!]
        i = m
      }
    }
    return top
  }
}

interface Placed {
  readonly node: number
  readonly at: string
}

/** Where an end stands: a node of the free floor, what it is, or why it cannot be placed. */
function place(ff: FreeFloor, end: WalkEnd): Placed[] | FreeWalkRefusal {
  const survey = ff.survey
  if ('outside' in end) {
    const outs = [...ff.gates.entries()].filter(([, g]) => g.outside !== null).map(([via, g]) => ({ node: g.outside!, at: via }))
    return outs.length === 0 ? { why: 'no way out', floor: ff.floor } : outs
  }
  if ('room' in end) {
    const room = survey.byId.get(end.room)
    if (room === undefined || !ff.zoneOfRoom.has(end.room)) {
      if (room !== undefined && room.facts.floor !== ff.floor) return { why: 'other floor', id: end.room, floor: room.facts.floor }
      // CNT-8: a zone of a room is walked to or from the middle of its own outline, on its room's floor.
      if (room !== undefined && room.facts.zoneOf !== undefined && room.polygon.length >= 3) return placePoint(ff, poleOfInaccessibility(room.polygon, undefined, room.holes).point, 'middle')
      return { why: 'unknown', id: end.room }
    }
    const p = ff.middle(room)
    return [{ node: ff.add({ p, zone: ff.zoneOfRoom.get(end.room)! }), at: 'middle' }]
  }
  if ('via' in end) {
    const gate = ff.gates.get(end.via)
    if (gate !== undefined) return [{ node: gate.gate, at: 'door' }]
    const opening = survey.plan.openings.find((o) => o.id === end.via)
    if (opening === undefined) return { why: 'unknown', id: end.via }
    const floorOf = survey.facts.openings.get(end.via)?.floor
    if (floorOf !== undefined && floorOf !== ff.floor) return { why: 'other floor', id: end.via, floor: floorOf }
    const unused = ff.unused.find((u) => u.via === end.via)
    if (unused !== undefined) return { why: 'no way', unused: [unused] }
    // A door in a wall standing in a room: its middle is on the room's floor.
    const p = openingPoint(survey.plan, opening)
    if (p === null) return { why: 'unknown', id: end.via }
    return placePoint(ff, p, 'door')
  }
  return placePoint(ff, end.point, 'given point')
}

function placePoint(ff: FreeFloor, p: Vec2, at: string): Placed[] | FreeWalkRefusal {
  const zone = ff.zoneAt(p)
  if (zone === null) return { why: 'off the floor', point: p }
  const by = ff.inside(zone, p)
  if (by.length > 0) return { why: 'in the way', point: p, by: [...new Set(by)] }
  return [{ node: ff.add({ p, zone }), at }]
}

/** The floor a walk is on: the start's. */
function floorOfEnd(survey: Survey, end: WalkEnd, given: string | undefined): string | null {
  if ('room' in end) return survey.byId.get(end.room)?.facts.floor ?? null
  if ('via' in end) return survey.facts.openings.get(end.via)?.floor ?? null
  if (given !== undefined) return given
  if ('point' in end) {
    const under = survey.rooms.filter((r) => r.polygon.length >= 3 && pointInPolygon(end.point, r.polygon, r.holes))
    return under[0]?.facts.floor ?? survey.facts.floors[0]?.id ?? null
  }
  return null
}

/**
 * ARE-99: the shortest walk on the free floor of one floor from `from` to `to` (or, to outside,
 * to the nearest way out by the walk), with the line, the doorways and the steps on it.
 */
export function freeWalk(survey: Survey, from: WalkEnd, to: WalkEnd, options: FreeWalkOptions = {}): FreeWalkAnswer {
  const refuse = (refused: FreeWalkRefusal): FreeWalkAnswer => ({ walk: null, refused })
  const floor = floorOfEnd(survey, from, options.floor)
  if (floor === null) return refuse('room' in from ? { why: 'unknown', id: from.room } : 'via' in from ? { why: 'unknown', id: from.via } : { why: 'off the floor', point: 'point' in from ? from.point : { x: 0, y: 0 } })
  const clearance = (options.width ?? limit('passableWidth')) / 2
  const ff = new FreeFloor(survey, floor, clearance, options.stepLimit ?? null)
  const starts = place(ff, from)
  if (!Array.isArray(starts)) return refuse(starts)
  const ends = place(ff, to)
  if (!Array.isArray(ends)) return refuse(ends)

  const dist: number[] = []
  const back: (null | { from: number; via: string | null })[] = []
  const done: boolean[] = []
  const wanted = new Map(ends.map((e) => [e.node, e.at] as const))
  // The straight line to the nearest end, which no walk is shorter than: the search goes first
  // where it can end soonest, and an end it takes is settled.
  const endPoints = ends.map((e) => ff.nodes[e.node]!.p)
  const bound = (v: number): number => {
    const p = ff.nodes[v]!.p
    let best = Infinity
    for (const q of endPoints) best = Math.min(best, far(p, q))
    return best
  }
  const heap = new Heap()
  for (const s of starts) {
    dist[s.node] = 0
    back[s.node] = null
    heap.push(s.node, bound(s.node))
  }
  let left = wanted.size
  while (heap.size > 0 && left > 0) {
    const { node: u } = heap.pop()
    if (done[u] === true) continue
    const d = dist[u]!
    done[u] = true
    if (wanted.has(u)) left--
    const relax = (v: number, length: number, via: string | null): void => {
      const through = d + length
      if (done[v] === true || through >= (dist[v] ?? Infinity) - tolerance('noLength')) return
      dist[v] = through
      back[v] = { from: u, via }
      heap.push(v, through + bound(v))
    }
    for (const l of ff.links.get(u) ?? []) relax(l.to, l.length, l.via)
    const zone = ff.nodes[u]!.zone
    if (zone === null) continue
    const p = ff.nodes[u]!.p
    for (const v of ff.byZone[zone]!) {
      if (v === u || done[v] === true) continue
      const q = ff.nodes[v]!.p
      const length = far(p, q)
      if (d + length >= (dist[v] ?? Infinity) - tolerance('noLength')) continue
      if (ff.sees(zone, p, q)) relax(v, length, null)
    }
  }

  const reached = ends.filter((e) => dist[e.node] !== undefined && done[e.node] === true).sort((a, b) => dist[a.node]! - dist[b.node]! || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  if (reached.length === 0) return refuse({ why: 'no way', unused: ff.unused })
  const best = reached[0]!
  const chain: number[] = []
  const vias: (string | null)[] = []
  for (let at: number | null = best.node; at !== null;) {
    chain.unshift(at)
    const b: { from: number; via: string | null } | null = back[at] ?? null
    vias.unshift(b?.via ?? null)
    at = b === null ? null : b.from
  }
  const startNode = chain[0]!
  const startAt = starts.find((s) => s.node === startNode)!.at

  // The legs, the doorways and the steps, walking the chain.
  const legs: { room: string; length: number }[] = []
  const addLeg = (room: string, length: number): void => {
    if (length <= tolerance('noLength')) return
    const last = legs.at(-1)
    if (last !== undefined && last.room === room) legs[legs.length - 1] = { room, length: last.length + length }
    else legs.push({ room, length })
  }
  let through = 0
  const doorways: WalkDoorway[] = []
  const around: string[] = []
  let lastRoom: string | null = null
  const crossDoorway = (via: string, into: string): void => {
    const known = ff.doorwayOf.get(via)
    if (known === undefined || doorways.at(-1)?.via === via) return
    doorways.push({ ...known, from: lastRoom ?? '', into })
  }
  for (let i = 1; i < chain.length; i++) {
    const a = ff.nodes[chain[i - 1]!]!
    const b = ff.nodes[chain[i]!]!
    const via = vias[i]!
    const length = far(a.p, b.p)
    if (via !== null) {
      through += length
      const into = b.zone === null ? null : roomAt(ff, b.zone, b.p, a.p)
      if (lastRoom === null && a.zone !== null) lastRoom = roomAt(ff, a.zone, a.p, b.p)
      if (b.zone !== null || i === chain.length - 1) {
        const target = into ?? (ff.gates.get(via)?.outside === chain[i] ? 'outside' : null)
        if (target !== null) {
          crossDoorway(via, target)
          lastRoom = target
        }
      }
      continue
    }
    if (a.zone === null) continue
    for (const piece of piecesByRoom(ff, a.zone, a.p, b.p)) {
      if (lastRoom !== null && lastRoom !== piece.room) {
        const side = ff.openSides.get(`${lastRoom}\u0000${piece.room}`)
        if (side !== undefined) crossDoorway(side, piece.room)
      }
      lastRoom = piece.room
      addLeg(piece.room, piece.length)
    }
    if (b.block !== undefined && i < chain.length - 1 && around.at(-1) !== b.block) around.push(b.block)
  }
  const same = tolerance('sameFloorLevel')
  const steps: WalkStep[] = []
  for (const d of doorways) {
    const s = ff.stepsAt.get(d.via)
    if (s === undefined) continue
    if (s.sill > same) steps.push({ at: d.via, kind: 'sill', height: s.sill, up: null })
    if (s.level !== null && d.into !== 'outside') steps.push({ at: d.via, kind: 'level', height: s.level.rise, up: s.level.upper === d.into })
  }
  const path: Vec2[] = []
  for (let i = 0; i < chain.length; i++) {
    const node = ff.nodes[chain[i]!]!
    // A gate in a doorway's hole lies on the line between its two sides: kept only at an end.
    if (node.zone === null && i > 0 && i < chain.length - 1 && ff.nodes[chain[i + 1]!]!.zone !== null) continue
    const last = path.at(-1)
    if (last === undefined || far(last, node.p) > tolerance('noLength')) path.push(node.p)
  }
  const endAt = 'outside' in to ? 'outside face of the door' : best.at
  const walk: FreeWalk = {
    floor,
    from: { point: ff.nodes[startNode]!.p, at: startAt },
    to: { point: ff.nodes[best.node]!.p, at: endAt },
    ...('outside' in to ? { exit: best.at } : {}),
    length: dist[best.node]!,
    path,
    legs,
    through,
    doorways,
    steps,
    around,
    others: 'outside' in to ? ends.filter((e) => e !== best).map((e) => ({ at: e.at, length: done[e.node] === true ? dist[e.node]! : null })).sort((a, b) => (a.length ?? Infinity) - (b.length ?? Infinity) || (a.at < b.at ? -1 : 1)) : [],
    unused: ff.unused,
    clearance,
  }
  return { walk, refused: null }
}

/** The room of a zone a point is in, looked for a hair toward `toward` when it is on an outline. */
function roomAt(ff: FreeFloor, zone: number, p: Vec2, toward: Vec2): string {
  const z = ff.zones[zone]!
  if (z.rooms.length === 1) return z.rooms[0]!.facts.id
  const d = sub(toward, p)
  const l = Math.hypot(d.x, d.y)
  const step = tolerance('walkProbe')
  const q = l < tolerance('noLength') ? p : { x: p.x + (d.x / l) * step, y: p.y + (d.y / l) * step }
  for (const probe of [q, p]) {
    const r = z.rooms.find((room) => pointInPolygon(probe, room.polygon, room.holes))
    if (r !== undefined) return r.facts.id
  }
  return z.rooms.reduce((best, r) => (nearRing(p, r.polygon, step) ? r : best), z.rooms[0]!).facts.id
}

/** A straight line across a zone, cut where it passes from one room into another, in order. */
function piecesByRoom(ff: FreeFloor, zone: number, a: Vec2, b: Vec2): { room: string; length: number }[] {
  const z = ff.zones[zone]!
  const length = far(a, b)
  if (z.rooms.length === 1) return [{ room: z.rooms[0]!.facts.id, length }]
  const ts = new Set([0, 1])
  const d = sub(b, a)
  for (const r of z.rooms) {
    for (const ring of [r.polygon, ...r.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const c = ring[i]!
        const e = sub(ring[(i + 1) % ring.length]!, c)
        const den = cross(d, e)
        if (Math.abs(den) < tolerance('noLength')) continue
        const t = cross(sub(c, a), e) / den
        const u = cross(sub(c, a), d) / den
        if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.add(t)
      }
    }
  }
  const sorted = [...ts].sort((x, y) => x - y)
  const out: { room: string; length: number }[] = []
  for (let i = 1; i < sorted.length; i++) {
    const t0 = sorted[i - 1]!
    const t1 = sorted[i]!
    if (t1 - t0 < tolerance('noLength')) continue
    const m = { x: a.x + d.x * ((t0 + t1) / 2), y: a.y + d.y * ((t0 + t1) / 2) }
    const room = z.rooms.find((r) => pointInPolygon(m, r.polygon, r.holes)) ?? null
    const id = room?.facts.id ?? roomAt(ff, zone, m, b)
    const piece = (t1 - t0) * length
    const last = out.at(-1)
    if (last !== undefined && last.room === id) out[out.length - 1] = { room: id, length: last.length + piece }
    else out.push({ room: id, length: piece })
  }
  return out
}
