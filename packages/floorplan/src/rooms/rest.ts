/**
 * WRT-106: the open plan left over, written as one room (`rest` on a room line).
 *
 *   room <id> "<name>" <use|-> rest                        the box round the floor's other rooms
 *   room <id> "<name>" <use|-> <w> x <d> at x,y rest       or the outline the line gives
 *   room <id> "<name>" <use|-> polygon x,y x,y ... rest
 *
 * The room is its outline less every other room of its floor, each grown by the wall between it
 * and the room left over, so the walls round the rooms it holds are worked out as every other wall
 * is. A room standing free inside it is a hole in it (ARE-6): its walls are the hole's. The shape is
 * worked out once the floor's rooms are all placed (the compiler's `derive`), so a room left over
 * with no outline of its own is never one another room is placed by.
 *
 * Pure: outlines in, the room's outline and its holes out, or the pieces it falls into.
 */
import polygonClipping, { type MultiPolygon, type Pair, type Polygon } from 'polygon-clipping'
import { tolerance } from '../geometry/tolerances'

type P = readonly [number, number]

/** A room left over: its outline, counter-clockwise, and its holes, clockwise. */
export interface RestShape {
  readonly outline: P[]
  readonly holes: P[][]
  readonly area: number
}

/** A piece of floor left over, for a refusal that names each: its area and its middle. */
export interface RestPiece {
  readonly area: number
  readonly at: P
}

/** A figure as the plan file would hold it, so two faces meant to meet meet to the bit. */
const settled = (v: number): number => Math.round(v * 1e9) / 1e9 + 0
const pair = (p: P): Pair => [settled(p[0]), settled(p[1])]

function signedArea(ring: readonly P[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/** A ring as polygon-clipping gives it (its first point again at its end) as plain points. */
function openRing(ring: readonly Pair[]): P[] {
  const out = ring.map((p) => [p[0], p[1]] as P)
  const first = out[0]
  const last = out[out.length - 1]
  if (first !== undefined && last !== undefined && out.length > 1 && first[0] === last[0] && first[1] === last[1]) out.pop()
  return out
}

/**
 * A room's outline grown outward by `t` all round, its corners mitred: the room and the wall round
 * it. Each side is moved out square to itself, and each outward corner filled to where the two
 * moved sides meet (bevelled where they would meet too far out, on a very sharp corner).
 */
export function grownOutline(poly: readonly P[], t: number): MultiPolygon {
  const ring = signedArea(poly) < 0 ? [...poly].reverse() : [...poly]
  const pieces: Polygon[] = [[ring.map(pair)]]
  if (t <= 0) return polygonClipping.union(pieces[0]!)
  const n = ring.length
  const normal = (a: P, b: P): P => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const L = Math.hypot(dx, dy)
    return L === 0 ? [0, 0] : [dy / L, -dx / L]
  }
  const out = (p: P, m: P, k: number): P => [p[0] + m[0] * k, p[1] + m[1] * k]
  for (let i = 0; i < n; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % n]!
    const m = normal(p, q)
    if (m[0] === 0 && m[1] === 0) continue
    pieces.push([[pair(p), pair(q), pair(out(q, m, t)), pair(out(p, m, t))]])
    // The corner at q, between this side and the next, filled when it turns outward.
    const r = ring[(i + 2) % n]!
    const m2 = normal(q, r)
    const turn = (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])
    if (turn <= 0 || (m2[0] === 0 && m2[1] === 0)) continue
    const along = 1 + m[0] * m2[0] + m[1] * m2[1]
    const a = out(q, m, t)
    const b = out(q, m2, t)
    if (along < tolerance('parallel')) pieces.push([[pair(q), pair(a), pair(b)]])
    else pieces.push([[pair(q), pair(a), pair(out(q, [(m[0] + m2[0]) / along, (m[1] + m2[1]) / along], t)), pair(b)]])
  }
  return polygonClipping.union(pieces[0]!, ...pieces.slice(1))
}

/**
 * The floor inside `outline` that the rooms `taken` (each already grown by its wall) leave: one
 * shape with its holes, or every piece it falls into (none when nothing is left). Pieces and holes
 * smaller than the smallest area a message names are slivers of the arithmetic, never floor.
 */
export function leftOver(outline: readonly P[], taken: readonly MultiPolygon[]): { shape: RestShape } | { pieces: RestPiece[] } {
  const smallest = tolerance('areaReported')
  const subject: Polygon = [outline.map(pair)]
  const left = taken.length === 0 ? polygonClipping.union(subject) : polygonClipping.difference(subject, ...taken)
  const shapes = left
    .map((polygon) => {
      const rings = polygon.map(openRing)
      const outer = rings[0]!
      const holes = rings.slice(1).filter((h) => Math.abs(signedArea(h)) >= smallest)
      const area = Math.abs(signedArea(outer)) - holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0)
      return { outer, holes, area }
    })
    .filter((s) => s.area >= smallest)
  if (shapes.length !== 1) {
    return {
      pieces: shapes.map((s) => {
        const xs = s.outer.map((p) => p[0])
        const ys = s.outer.map((p) => p[1])
        return { area: s.area, at: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] as P }
      }),
    }
  }
  const one = shapes[0]!
  const outer = signedArea(one.outer) < 0 ? [...one.outer].reverse() : one.outer
  const holes = one.holes.map((h) => (signedArea(h) > 0 ? [...h].reverse() : h))
  return { shape: { outline: outer, holes, area: one.area } }
}
