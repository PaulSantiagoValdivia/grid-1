/**
 * ARE-99: a room walked along its walls at an offset, as a robot cleans or a guard patrols it.
 *
 * The room's floor is set in from every side of its outline and its holes by the offset, and
 * kept the offset clear of the fixtures and columns standing in it; what is left is walked round
 * its outer edge. A room narrower than twice the offset somewhere falls into pieces, each walked
 * on its own. Corners are mitred: a square corner is passed the offset from both walls.
 */
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { cutOutline, piecesAsRings, ringOf } from '@ongrid/floorplan/geometry/polygons'
import type { Survey, SurveyRoom } from './survey'
import { fixturesOf } from './use'

type Geom = Parameters<typeof cutOutline>[1]

/** One loop walked along the walls. */
export interface WallLoop {
  /** The loop's corners in walking order, counter-clockwise, the first not repeated at the end. */
  readonly path: readonly Vec2[]
  /** Its length, closed. */
  readonly length: number
}

export interface WallWalk {
  readonly room: string
  readonly offset: number
  /** The loops, longest first: more than one where the room is too narrow somewhere to pass. */
  readonly loops: readonly WallLoop[]
  /** The fixtures and columns standing in the room's reach that it keeps clear of, by id. */
  readonly around: readonly string[]
}

/** A strip `half` either side of the segment a-b, `half` past each end. */
function strip(a: Vec2, b: Vec2, half: number): Vec2[] {
  const l = Math.hypot(b.x - a.x, b.y - a.y)
  if (l < tolerance('noLength')) return []
  const d = { x: ((b.x - a.x) / l) * half, y: ((b.y - a.y) / l) * half }
  const n = { x: -d.y, y: d.x }
  return [
    { x: a.x - d.x - n.x, y: a.y - d.y - n.y },
    { x: b.x + d.x - n.x, y: b.y + d.y - n.y },
    { x: b.x + d.x + n.x, y: b.y + d.y + n.y },
    { x: a.x - d.x + n.x, y: a.y - d.y + n.y },
  ]
}

const closed = (points: readonly Vec2[]): number => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length]!
  return sum + Math.hypot(q.x - p.x, q.y - p.y)
}, 0)

/** The loops a room is walked by along its walls at `offset` metres, or null when the floor cannot be cut. */
export function wallWalk(survey: Survey, room: SurveyRoom, offset: number): WallWalk | null {
  const cutters: Geom[] = []
  for (const ring of [room.polygon, ...room.holes]) {
    for (let i = 0; i < ring.length; i++) {
      const s = strip(ring[i]!, ring[(i + 1) % ring.length]!, offset)
      if (s.length > 0) cutters.push([ringOf(s)])
    }
  }
  const around: string[] = []
  const box = (points: readonly Vec2[]): [number, number, number, number] => [Math.min(...points.map((p) => p.x)), Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.x)), Math.max(...points.map((p) => p.y))]
  const [x0, y0, x1, y1] = box(room.polygon)
  for (const o of fixturesOf(survey).obstacles(room.facts.floor)) {
    const [a0, b0, a1, b1] = box(o.outline)
    if (a1 < x0 || a0 > x1 || b1 < y0 || b0 > y1) continue
    // The fixture and a strip round each of its sides: kept the offset clear.
    const pieces: Geom[] = [[ringOf(o.outline)]]
    for (let i = 0; i < o.outline.length; i++) {
      const s = strip(o.outline[i]!, o.outline[(i + 1) % o.outline.length]!, offset)
      if (s.length > 0) pieces.push([ringOf(s)])
    }
    cutters.push(...pieces)
    around.push(o.id)
  }
  const floor: Geom = [ringOf(room.polygon), ...room.holes.map(ringOf)]
  const left = cutOutline('difference', floor, cutters)
  if (left === null) return null
  const loops = piecesAsRings(left)
    .map((piece) => ({ path: piece.outline, length: closed(piece.outline) }))
    .filter((loop) => loop.path.length >= 3)
    .sort((a, b) => b.length - a.length)
  return { room: room.facts.id, offset, loops, around }
}
