/**
 * LVL-36: the line a roof's eaves follow, from the walls it stands on.
 *
 * A roof's walls are read as their centre lines, a curved wall as the chords it is traced by
 * (`wallSegments`), so a round or oval floor's roof stands on its curve and not on its walls' end
 * points. Joined end to end they make the eaves line (`eavesRings`): closed rings, one per separate
 * block, each turning counter-clockwise, with the corners where it runs straight on taken out. Where
 * the lines do not close into rings (a wall standing apart, a T where three meet) there are none,
 * and the roof stands on its rectangle as before.
 *
 * Over a ring whose sides all run along the roof frame's two axes (an L, a T, a U), the roof is laid
 * as wings: the largest rectangles the ring holds (`roofWings`), overlapping, each roofed on its own.
 *
 * Pure arithmetic on the walls' numbers, and never throws.
 */

import type { Wall } from './plan'
import { wallSegments } from './wall'
import { inRing, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import type { RoofFrame } from '../types/roofFrame'

/** A straight line between two points of the plan, as `types/roofFrame.ts` reads lines. */
export type EavesLine = { readonly start: readonly [number, number]; readonly end: readonly [number, number] }

/** The lines a roof stands on, a curved wall as its chords; a line that is no wall is kept as it is. */
export function eavesLines(lines: readonly (EavesLine | Wall)[]): EavesLine[] {
  return lines.flatMap((line): EavesLine[] => {
    if (!('arc' in line) || line.arc === undefined) return [line]
    try {
      return wallSegments(line as Wall).map((s): EavesLine => ({ start: [s.start.x, s.start.y], end: [s.end.x, s.end.y] }))
    } catch {
      return [line]
    }
  })
}

const signedArea = (ring: readonly Vec2[]): number => {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

/** The turn at `b` from `a` to `c`: positive to the left. */
const turn = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)

/** The lines joined end to end into one closed ring (`eavesRings`), or null when they make none or several. */
export function eavesRing(lines: readonly EavesLine[]): Vec2[] | null {
  const rings = eavesRings(lines)
  return rings !== null && rings.length === 1 ? rings[0]! : null
}

/**
 * The lines joined end to end into closed rings, each counter-clockwise, its straight-on corners
 * taken out; null when they do not all make rings with an area. Ends closer than `joint` are one
 * point.
 */
export function eavesRings(lines: readonly EavesLine[]): Vec2[][] | null {
  const near = tolerance('joint')
  const points: Vec2[] = []
  const pointOf = ([x, y]: readonly [number, number]): number => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return -1
    const found = points.findIndex((p) => Math.abs(p.x - x) <= near && Math.abs(p.y - y) <= near)
    if (found >= 0) return found
    points.push({ x, y })
    return points.length - 1
  }
  const links = new Map<number, number[]>()
  const link = (a: number, b: number): void => {
    links.set(a, [...(links.get(a) ?? []), b])
  }
  for (const line of lines) {
    const a = pointOf(line.start)
    const b = pointOf(line.end)
    if (a < 0 || b < 0) return null
    if (a === b) continue
    link(a, b)
    link(b, a)
  }
  if (points.length < 3 || points.some((_, i) => links.get(i)?.length !== 2)) return null
  // Walk round from each point not yet met; every point is met once.
  const met = new Set<number>()
  const rings: Vec2[][] = []
  for (let first = 0; first < points.length; first++) {
    if (met.has(first)) continue
    const order: number[] = [first]
    met.add(first)
    let previous = -1
    let at = first
    for (;;) {
      const next = links.get(at)!.find((n) => n !== previous) ?? links.get(at)![0]!
      if (next === first) break
      if (met.has(next)) return null
      order.push(next)
      met.add(next)
      previous = at
      at = next
    }
    let ring = order.map((i) => points[i]!)
    if (ring.length < 3 || Math.abs(signedArea(ring)) <= tolerance('noArea')) return null
    if (signedArea(ring) < 0) ring = ring.reverse()
    rings.push(straightOn(ring))
  }
  // A ring inside another (a courtyard) is no separate block: the outline is not read as rings.
  if (rings.some((ring, i) => rings.some((other, j) => j !== i && inRing(ring[0]!, ringOf(other))))) return null
  return rings
}

/** The ring less its corners where it runs straight on. */
function straightOn(ring: readonly Vec2[]): Vec2[] {
  let out = [...ring]
  for (let changed = true; changed && out.length > 3; ) {
    changed = false
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length]!
      const b = out[i]!
      const c = out[(i + 1) % out.length]!
      const span = Math.hypot(c.x - a.x, c.y - a.y)
      if (span > 0 && Math.abs(turn(a, b, c)) / span <= tolerance('joint')) {
        out = out.filter((_, k) => k !== i)
        changed = true
        break
      }
    }
  }
  return out
}

/** Whether a counter-clockwise ring turns left, or runs straight, at every corner. */
export function isConvexRing(ring: readonly Vec2[]): boolean {
  return ring.every((b, i) => {
    const a = ring[(i + ring.length - 1) % ring.length]!
    const c = ring[(i + 1) % ring.length]!
    const span = Math.hypot(c.x - a.x, c.y - a.y)
    return span === 0 || turn(a, b, c) / span >= -tolerance('joint')
  })
}

const along = (frame: RoofFrame, p: Vec2): { readonly u: number; readonly v: number } => ({
  u: p.x * frame.east.x + p.y * frame.east.y,
  v: p.x * frame.north.x + p.y * frame.north.y
})

/** Whether the ring is the frame's own rectangle: four corners, each on a corner of the frame. */
export function isFrameRectangle(ring: readonly Vec2[], frame: RoofFrame): boolean {
  if (ring.length !== 4) return false
  const near = tolerance('joint')
  return ring.every((p) => {
    const { u, v } = along(frame, p)
    return (Math.abs(u - frame.west) <= near || Math.abs(u - frame.eastEdge) <= near) && (Math.abs(v - frame.south) <= near || Math.abs(v - frame.northEdge) <= near)
  })
}

/** A wing of a roof: a rectangle of the frame's axes, in metres along `east` and along `north`. */
export interface WingBox {
  readonly west: number
  readonly eastEdge: number
  readonly south: number
  readonly northEdge: number
}

/**
 * The largest rectangles a ring of square corners holds, in the frame's axes: every rectangle of
 * the grid its corners make that lies wholly inside it and in no larger one. Null when a side of the
 * ring runs along neither axis, or there would be more than `roofWingsMost` of them.
 */
export function roofWings(ring: readonly Vec2[], frame: RoofFrame): WingBox[] | null {
  const near = tolerance('joint')
  const local = ring.map((p) => along(frame, p))
  for (let i = 0; i < local.length; i++) {
    const a = local[i]!
    const b = local[(i + 1) % local.length]!
    if (Math.abs(a.u - b.u) > near && Math.abs(a.v - b.v) > near) return null
  }
  const places = (values: number[]): number[] =>
    [...values].sort((x, y) => x - y).filter((value, i, all) => i === 0 || value - all[i - 1]! > near)
  const us = places(local.map((p) => p.u))
  const vs = places(local.map((p) => p.v))
  const cols = us.length - 1
  const rows = vs.length - 1
  if (cols < 1 || rows < 1) return null
  // Which cells of the grid lie inside the ring: their middles.
  const inside: boolean[][] = []
  for (let i = 0; i < cols; i++) {
    inside.push([])
    for (let j = 0; j < rows; j++) inside[i]!.push(inLocal(local, (us[i]! + us[i + 1]!) / 2, (vs[j]! + vs[j + 1]!) / 2))
  }
  const full = (i0: number, i1: number, j0: number, j1: number): boolean => {
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!inside[i]![j]) return false
    return true
  }
  const boxes: [number, number, number, number][] = []
  for (let i0 = 0; i0 < cols; i0++) {
    for (let i1 = i0; i1 < cols; i1++) {
      for (let j0 = 0; j0 < rows; j0++) {
        for (let j1 = j0; j1 < rows; j1++) {
          if (!full(i0, i1, j0, j1)) continue
          // Largest: it cannot grow by a column or a row on any side.
          const grows = (i0 > 0 && full(i0 - 1, i1, j0, j1)) || (i1 < cols - 1 && full(i0, i1 + 1, j0, j1)) || (j0 > 0 && full(i0, i1, j0 - 1, j1)) || (j1 < rows - 1 && full(i0, i1, j0, j1 + 1))
          if (grows) continue
          boxes.push([i0, i1, j0, j1])
          if (boxes.length > limit('roofWingsMost')) return null
        }
      }
    }
  }
  return boxes.map(([i0, i1, j0, j1]) => ({ west: us[i0]!, eastEdge: us[i1 + 1]!, south: vs[j0]!, northEdge: vs[j1 + 1]! }))
}

/** Whether a point, in the frame's axes, lies inside a ring in the same axes: an even-odd count. */
function inLocal(ring: readonly { readonly u: number; readonly v: number }[], u: number, v: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.v > v !== b.v > v && u < ((b.u - a.u) * (v - a.v)) / (b.v - a.v) + a.u) inside = !inside
  }
  return inside
}
