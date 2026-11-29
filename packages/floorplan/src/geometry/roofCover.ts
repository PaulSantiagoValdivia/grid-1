/**
 * What part of its floor a roof stands over (LVL-31): the roof's `over` (`RoofOverSchema`), worked
 * out on plan, and the lines its eaves' rectangle stands on (`types/roofFrame.ts`).
 *
 * - `open`: the floor's outline (`floorOutline`, the walls' outer faces) less the outlines of the
 *   floors of a higher `level`. Read by level, not by elevation: the elevations read the walls'
 *   tops, which read the roof. Its rectangle stands on the floor's outside walls (every solid wall
 *   when none is stated outside) whose middle lies in it, else on its own edges.
 * - `rooms`: those rooms of the floor and their solid walls. Its rectangle stands on the walls the
 *   rooms name in their boundaries. A room the list names that is not on the floor is left out, and
 *   the check names it (`floor/roof-over-misplaced`).
 * - `outline`: that outline and the solid walls whose middle lies on or in it. Its rectangle stands
 *   on the outline's edges, so an outline drawn on the walls' lines frames the roof as they would.
 *
 * A point is under the roof when it lies in what the roof covers, or within `gap` of its edge.
 * Pure, kept with the plan it was worked out on, and never throws.
 */

import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan, RoofOver, Wall } from './plan'
import { indexPlan } from './plan'
import { floorOf, planFloors, planForFloor, wallsOnFloor, wholePlan } from './floors'
import { floorOutline } from './spaces'
import { tryRoomShape } from './room'
import { wallLength, wallPointAt, wallPolygon } from './wall'
import { cutOutline, inPieces, multiArea, ringOf } from './polygons'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

type Line = { readonly start: readonly [number, number]; readonly end: readonly [number, number] }

export interface RoofCover {
  /** What the roof covers on plan; empty when it covers none of the floor. */
  readonly pieces: MultiPolygon
  /** The lines its eaves' rectangle stands on. */
  readonly lines: readonly Line[]
  /** The rooms `over` lists that are not rooms of the floor, in its order. */
  readonly left: readonly string[]
}

const kept = new WeakMap<FloorPlan, Map<string, RoofCover | null>>()

/**
 * What a floor's roof covers, by its `over`, or null when the floor's outline, or one above it,
 * cannot be worked out: the roof then stands over the whole floor, as one that states no `over`.
 */
export function roofCover(plan: FloorPlan, floor: string, over: RoofOver): RoofCover | null {
  const { whole } = wholePlan(plan)
  let byFloor = kept.get(whole)
  if (byFloor === undefined) {
    byFloor = new Map()
    kept.set(whole, byFloor)
  }
  const key = `${floor}\u0000${JSON.stringify(over)}`
  if (byFloor.has(key)) return byFloor.get(key)!
  let found: RoofCover | null
  try {
    found = coverOf(whole, floor, over)
  } catch {
    found = null
  }
  byFloor.set(key, found)
  return found
}

/** Whether a point lies in what the roof covers, or within `gap` of its edge. */
export function inCover(pieces: MultiPolygon, p: Vec2): boolean {
  if (inPieces(pieces, p)) return true
  const slack = tolerance('gap')
  for (const polygon of pieces) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i]!
        const [bx, by] = ring[(i + 1) % ring.length]!
        if (toSegment(p, ax, ay, bx, by) <= slack) return true
      }
    }
  }
  return false
}

function toSegment(p: Vec2, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const span = dx * dx + dy * dy
  const t = span > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / span)) : 0
  return Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t))
}

const middleOf = (wall: Wall): Vec2 => wallPointAt(wall, wallLength(wall) / 2)

/** The walls' bodies, each run past its ends by half its thickness, so the corners where they meet are in. */
const wallPieces = (walls: readonly Wall[]): MultiPolygon[] =>
  walls.flatMap((wall) => {
    if (!(wall.thickness > 0)) return []
    const half = { left: wall.thickness / 2, right: wall.thickness / 2 }
    const ring = wallPolygon(wall, { start: half, end: half })
    return ring.length >= 3 ? [[[ringOf(ring)]] as MultiPolygon] : []
  })

const joined = (subject: MultiPolygon, more: readonly MultiPolygon[]): MultiPolygon => (more.length === 0 ? subject : (cutOutline('union', subject, more) ?? subject))

const edgesOf = (pieces: MultiPolygon): Line[] =>
  pieces.flatMap((polygon) => {
    const ring = polygon[0] ?? []
    return ring.map((start, i) => ({ start, end: ring[(i + 1) % ring.length]! }))
  })

const ringPieces = (rings: readonly (readonly Vec2[])[]): MultiPolygon[] => rings.filter((ring) => ring.length >= 3).map((ring): MultiPolygon => [[ringOf(ring)]])

function coverOf(whole: FloorPlan, floor: string, over: RoofOver): RoofCover | null {
  const solid = wallsOnFloor(whole, floor).filter((wall) => wall.virtual !== true)
  if (over === 'open') {
    const own = floorOutline(whole, floor)
    if (own === null) return null
    const here = planFloors(whole).find((f) => f.id === floor)
    const level = here !== undefined && Number.isFinite(here.level) ? here.level : 0
    const above: MultiPolygon[] = []
    for (const f of planFloors(whole)) {
      if (f.id === floor || !(Number.isFinite(f.level) && f.level > level)) continue
      const rings = floorOutline(whole, f.id)
      if (rings === null) return null
      above.push(...ringPieces(rings))
    }
    const outline = ringPieces(own)
    if (outline.length === 0) return { pieces: [], lines: [], left: [] }
    const all = joined(outline[0]!, outline.slice(1))
    const pieces = above.length === 0 ? all : cutOutline('difference', all, above)
    if (pieces === null) return null
    const open = multiArea(pieces) > tolerance('noArea') ? pieces : []
    const outside = solid.filter((wall) => wall.kind === 'exterior')
    const standing = (outside.length > 0 ? outside : solid).filter((wall) => inPieces(open, middleOf(wall)))
    return { pieces: open, lines: standing.length > 0 ? standing : edgesOf(open), left: [] }
  }
  if (over.outline !== undefined) {
    const points = over.outline.map(([x, y]): Vec2 => ({ x, y }))
    const last = points[points.length - 1]!
    const ring = points.length > 3 && last.x === points[0]!.x && last.y === points[0]!.y ? points.slice(0, -1) : points
    const outline: MultiPolygon = [[ringOf(ring)]]
    const on = solid.filter((wall) => inCover(outline, middleOf(wall)))
    const pieces = joined(outline, wallPieces(on))
    const lines = ring.map((p, i): Line => {
      const q = ring[(i + 1) % ring.length]!
      return { start: [p.x, p.y], end: [q.x, q.y] }
    })
    return { pieces, lines, left: [] }
  }
  const listed = over.rooms ?? []
  const slice = planForFloor(whole, floor)
  const index = indexPlan(slice)
  const rooms = listed.map((id) => whole.rooms.find((room) => room.id === id && floorOf(room) === floor))
  const left = listed.filter((_, i) => rooms[i] === undefined)
  const shapes: MultiPolygon[] = []
  const named = new Set<string>()
  for (const room of rooms) {
    if (room === undefined) continue
    const shape = tryRoomShape(room, index)
    if (shape !== null && shape.polygon.length >= 3) shapes.push([[ringOf(shape.polygon), ...shape.holes.map(ringOf)]])
    for (const id of room.boundary) named.add(id)
  }
  const bounding = slice.walls.filter((wall) => named.has(wall.id))
  if (shapes.length === 0) return { pieces: [], lines: bounding, left }
  const pieces = joined(shapes[0]!, [...shapes.slice(1), ...wallPieces(bounding.filter((wall) => wall.virtual !== true))])
  return { pieces, lines: bounding, left }
}
