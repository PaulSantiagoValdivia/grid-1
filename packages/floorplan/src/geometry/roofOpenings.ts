/**
 * WRT-109: a window whose top follows the roof (`toRoof`, C20): gable glazing from the floor to the
 * ridge, a trapezoid under one slope, a pentagon under the ridge.
 *
 * Its head is its wall's top over it (`wallTopProfile`: the roof's underside over the wall's line,
 * or the wall's own height where no roof cuts it), less `roofGlazingHead`, the strip of wall kept
 * between the glass and the roof. Its `height` is what the plan states as its highest reach above
 * its sill, which rooms text works out when it writes it; what draws or measures it reads its shape
 * here:
 *
 * - `headAlong`: the head as points along the wall, from its near edge to its far edge, turning
 *   where the wall's top turns;
 * - `openingShape`: its outline in the wall's elevation (`u` along the wall from its start, `z` up
 *   from the floor), clockwise from its sill at its near edge, as a hole in a wall is wound;
 * - `openingFaceArea`: the area of that shape, its glazed area (a window that does not follow the
 *   roof: its width by its height, as before);
 * - `underHead`: the boxes of its frame and glass (`openingParts`) cut into pieces no wider than
 *   `roofGlazingStep`, each as high as the head over it, so the 3D view and the GLB show its shape.
 *
 * Pure, and never throws on a plan the schema read.
 */
import type { FloorPlan, Opening, Wall } from './plan'
import type { OpeningBox } from './openingParts'
import { topAt, wallTopProfile, type WallTopPoint } from './roofs'
import { limit, tolerance } from './tolerances'
import { openingSpan } from './wall'

/** A point of a head: `u` metres along the wall from its start, `z` metres above the floor. */
export interface HeadPoint {
  readonly u: number
  readonly z: number
}

/** Whether an opening's top follows the roof: a window that states `toRoof`. */
export function followsRoof(opening: Pick<Opening, 'type' | 'toRoof'>): boolean {
  return opening.type === 'window' && opening.toRoof === true
}

/** The head of a window that follows the roof, along its width, under its wall's top `top` (null: the wall's own height). */
export function headAlong(opening: Pick<Opening, 'offset' | 'width'>, wall: Pick<Wall, 'height'>, top: readonly WallTopPoint[] | null): HeadPoint[] {
  const span = openingSpan(opening as Opening)
  const gap = limit('roofGlazingHead')
  if (top === null || top.length === 0) return [{ u: span.from, z: wall.height - gap }, { u: span.to, z: wall.height - gap }]
  const us = [span.from, ...top.map((p) => p.u).filter((u) => u > span.from + tolerance('noLength') && u < span.to - tolerance('noLength')), span.to]
  return us.map((u) => ({ u, z: topAt(top, u) - gap }))
}

/** The head of a window that follows the roof on the plan as it is, or null for any other opening. */
export function openingHead(plan: FloorPlan, opening: Opening, wall: Wall): HeadPoint[] | null {
  return followsRoof(opening) ? headAlong(opening, wall, wallTopProfile(plan, wall)) : null
}

/** The highest a head reaches above the floor. */
export function headReach(head: readonly HeadPoint[]): number {
  return Math.max(...head.map((p) => p.z))
}

/** The lowest a head stands above the floor. */
export function headLow(head: readonly HeadPoint[]): number {
  return Math.min(...head.map((p) => p.z))
}

/** Its outline in the wall's elevation, clockwise: up its near edge, along its head, down its far edge. */
export function openingShape(opening: Pick<Opening, 'sill'>, head: readonly HeadPoint[]): { x: number; y: number }[] {
  const first = head[0]!
  const last = head[head.length - 1]!
  return [{ x: first.u, y: opening.sill }, ...head.map((p) => ({ x: p.u, y: p.z })), { x: last.u, y: opening.sill }]
}

/** The area between its sill and its head, in square metres. */
export function shapeArea(opening: Pick<Opening, 'sill'>, head: readonly HeadPoint[]): number {
  let area = 0
  for (let i = 1; i < head.length; i++) {
    const a = head[i - 1]!
    const b = head[i]!
    area += ((Math.max(0, a.z - opening.sill) + Math.max(0, b.z - opening.sill)) / 2) * (b.u - a.u)
  }
  return area
}

/** The area of an opening's face, its glazed area for a window: its shape's when it follows the roof, else its width by its height. */
export function openingFaceArea(plan: FloorPlan, opening: Opening, wall: Wall | undefined): number {
  const head = wall === undefined ? null : openingHead(plan, opening, wall)
  return head === null ? opening.width * opening.height : shapeArea(opening, head)
}

/** The head's height over a stretch `from` to `to` along the wall: its lowest there, so nothing stands above it. */
function headOver(head: readonly HeadPoint[], from: number, to: number): number {
  const at = (u: number): number => {
    if (u <= head[0]!.u) return head[0]!.z
    for (let i = 1; i < head.length; i++) {
      const a = head[i - 1]!
      const b = head[i]!
      if (u <= b.u) return b.u === a.u ? b.z : a.z + ((b.z - a.z) * (u - a.u)) / (b.u - a.u)
    }
    return head[head.length - 1]!.z
  }
  return Math.min(at(from), at(to), ...head.filter((p) => p.u > from && p.u < to).map((p) => p.z))
}

/**
 * The boxes of a window that follows the roof, cut along the wall into pieces no wider than
 * `roofGlazingStep` (and where its head turns), each lowered by as much as its head over that piece
 * stands below the window's top (`sill + height`). A member across its top (its head) moves down
 * whole; one rising from below keeps its foot. A piece left with no height is dropped.
 */
export function underHead(boxes: readonly OpeningBox[], opening: Pick<Opening, 'sill' | 'height'>, head: readonly HeadPoint[]): OpeningBox[] {
  const top = opening.sill + opening.height
  const step = limit('roofGlazingStep')
  const room = tolerance('noLength')
  const turns = head.map((p) => p.u)
  const out: OpeningBox[] = []
  for (const box of boxes) {
    const [a0, a1] = box.along
    const cuts = new Set<number>([a0, a1, ...turns.filter((u) => u > a0 && u < a1)])
    const pieces = Math.ceil((a1 - a0) / step)
    for (let k = 1; k < pieces; k++) cuts.add(a0 + ((a1 - a0) * k) / pieces)
    const places = [...cuts].sort((x, y) => x - y)
    const across = box.up[0] > (opening.sill + top) / 2
    for (let k = 0; k + 1 < places.length; k++) {
      const from = places[k]!
      const to = places[k + 1]!
      if (!(to - from > room)) continue
      const lift = Math.min(0, headOver(head, from, to) - top)
      const up: [number, number] = across ? [box.up[0] + lift, box.up[1] + lift] : [box.up[0], box.up[1] + lift]
      if (up[1] - up[0] > room) out.push({ part: box.part, along: [from, to], across: box.across, up })
    }
  }
  return out
}
