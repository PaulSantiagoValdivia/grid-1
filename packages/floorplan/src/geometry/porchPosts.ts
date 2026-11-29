/**
 * VEW-93: a roofed outdoor space on posts, for the presentation look of a 3D still.
 *
 * A porch, a lanai or a carport (C26) is drawn as a room, so its own edges stand as full walls and
 * it reads as a closed box. `withPorchPosts` gives the picture a plan in which each roofed outdoor
 * space stands on square posts (`columns`, C25) instead:
 *
 * - its own edges, the walls it lists that bound no room (`outdoorOnlyWalls`), become dividing
 *   lines; a railing stays a railing;
 * - a straight outside wall it shares with the building's rooms, one wall down the side of the
 *   house and the porch, is opened over the porch's stretch, from its floor to its top, with no
 *   room across it there;
 * - posts stand along each of those edges and stretches, at their ends and no farther apart than
 *   `porchPostSpacing`, except where a wall of the building stands: it carries the roof there.
 *
 * Only a picture reads the plan it returns: it is never measured, checked or written. Pure, and the
 * plan given is never changed.
 */

import type { Column, Opening } from '../types/floorplan'
import type { FloorPlan, Wall } from './plan'
import { indexPlan, roomWallIds } from './plan'
import { floorOf } from './floors'
import { isOutdoor, outdoorOnlyWalls, outdoorRoofed } from './outdoor'
import { tryRoomShape } from './room'
import { wallPeak } from './roofs'
import { limit, tolerance } from './tolerances'
import { distance, dot, sub, type Vec2 } from './vec2'
import { wallFrameAt, wallLength, wallSegments } from './wall'

/** A stretch of a wall's axis, from `from` to `to` metres along it. */
interface Stretch {
  readonly from: number
  readonly to: number
}

/** How far a point lies from a straight piece of a wall's axis between `from` and `to` along it. */
function fromPiece(p: Vec2, piece: { start: Vec2; dir: Vec2; length: number }, from = 0, to = piece.length): number {
  const t = Math.max(from, Math.min(to, dot(sub(p, piece.start), piece.dir)))
  return distance(p, { x: piece.start.x + piece.dir.x * t, y: piece.start.y + piece.dir.y * t })
}

/** Where the posts along a stretch of a wall stand: its two ends and as many evenly between as the spacing needs. */
function postPlaces(wall: Wall, stretch: Stretch): Vec2[] {
  const span = stretch.to - stretch.from
  if (!(span > 0)) return []
  const bays = Math.max(1, Math.ceil(span / limit('porchPostSpacing') - tolerance('touch')))
  const out: Vec2[] = []
  for (let i = 0; i <= bays; i++) out.push(wallFrameAt(wall, stretch.from + (span * i) / bays).point)
  return out
}

/** The stretch of a straight wall's axis a room's outline runs along, or null when it runs along none of it. */
function runAlong(wall: Wall, outline: readonly Vec2[]): Stretch | null {
  const [axis] = wallSegments(wall)
  if (axis === undefined || !(axis.length > 0)) return null
  const reach = wall.thickness / 2 + tolerance('touch')
  const along = outline.filter((p) => fromPiece(p, axis, -Infinity, Infinity) <= reach).map((p) => dot(sub(p, axis.start), axis.dir))
  if (along.length < 2) return null
  const from = Math.max(0, Math.min(...along))
  const to = Math.min(axis.length, Math.max(...along))
  return to > from ? { from, to } : null
}

export interface PorchEdges {
  /** The roofed outdoor spaces' own edges, drawn as dividing lines on posts. */
  readonly own: ReadonlySet<string>
  /** The building's straight walls each opened over a roofed outdoor space's stretch. */
  readonly opened: ReadonlyMap<string, Stretch>
}

/** The edges each roofed outdoor space stands on posts in place of. */
export function porchEdges(plan: FloorPlan): PorchEdges {
  const roofed = plan.rooms.filter((room) => outdoorRoofed(room) === true)
  if (roofed.length === 0) return { own: new Set(), opened: new Map() }
  const index = indexPlan(plan)
  const outdoorOnly = outdoorOnlyWalls(index)
  const own = new Set(roofed.flatMap((room) => roomWallIds(room)).filter((id) => outdoorOnly.has(id)))
  const opened = new Map<string, Stretch>()
  const size = limit('porchPostSize')
  for (const room of roofed) {
    const shape = tryRoomShape(room, index)
    if (shape === null) continue
    for (const id of roomWallIds(room)) {
      const wall = index.wallsById.get(id)
      if (wall === undefined || own.has(id) || wall.virtual === true || wall.arc !== undefined || opened.has(id)) continue
      const porch = runAlong(wall, shape.polygon)
      if (porch === null || porch.to - porch.from <= size) continue
      // Across a room of the building the wall is the porch's back wall, and stays.
      const indoor = plan.rooms.filter((other) => !isOutdoor(other) && roomWallIds(other).includes(id))
      const across = indoor.some((other) => {
        const outline = tryRoomShape(other, index)?.polygon
        const run = outline === undefined ? null : runAlong(wall, outline)
        return run !== null && Math.min(run.to, porch.to) - Math.max(run.from, porch.from) > size
      })
      if (across || indoor.length === 0) continue
      // Opened to the wall's end where all that is left there is its corner.
      const corner = wall.thickness + size
      const length = wallLength(wall)
      opened.set(id, { from: porch.from <= corner ? 0 : porch.from, to: length - porch.to <= corner ? length : porch.to })
    }
  }
  return { own, opened }
}

/** VEW-93: how many edges a presentation still stands on posts. */
export function porchWalls(plan: FloorPlan): ReadonlySet<string> {
  const { own, opened } = porchEdges(plan)
  return new Set([...own, ...opened.keys()])
}

/**
 * The plan with each roofed outdoor space on posts, for a picture; the plan itself when it has
 * none. The posts' and openings' ids start `post:` and no part of the plan has one.
 */
export function withPorchPosts(plan: FloorPlan): FloorPlan {
  const { own, opened } = porchEdges(plan)
  if (own.size === 0 && opened.size === 0) return plan
  const size = limit('porchPostSize')
  const byId = new Map(plan.walls.map((wall) => [wall.id, wall] as const))
  // What still stands to carry the roof: the walls neither drawn as posts nor dividing lines, an
  // opened wall only beyond its opening.
  const standing = plan.walls.filter((wall) => !own.has(wall.id) && wall.virtual !== true)
  const carried = (p: Vec2, floor: string): boolean =>
    standing.some((wall) => {
      if (floorOf(wall) !== floor) return false
      const reach = wall.thickness / 2 + size / 2
      const gap = opened.get(wall.id)
      if (gap === undefined) return wallSegments(wall).some((piece) => fromPiece(p, piece) <= reach)
      const [axis] = wallSegments(wall)
      return axis !== undefined && ((gap.from > 0 && fromPiece(p, axis, 0, gap.from) <= reach) || (gap.to < axis.length && fromPiece(p, axis, gap.to, axis.length) <= reach))
    })

  const posts: Column[] = []
  const placed = new Map<string, Vec2[]>()
  const stretches: [Wall, Stretch][] = [
    ...plan.walls.filter((wall) => own.has(wall.id)).map((wall): [Wall, Stretch] => [wall, { from: 0, to: wallLength(wall) }]),
    ...[...opened].map(([id, stretch]): [Wall, Stretch] => [byId.get(id)!, stretch]),
  ]
  for (const [wall, stretch] of stretches) {
    const floor = floorOf(wall)
    const here = placed.get(floor) ?? []
    placed.set(floor, here)
    for (const p of postPlaces(wall, stretch)) {
      if (here.some((q) => distance(p, q) < size) || carried(p, floor)) continue
      here.push(p)
      posts.push({ id: `post:${wall.id}:${posts.length + 1}`, shape: 'square', width: size, at: [p.x, p.y], ...(wall.floor === undefined ? {} : { floor: wall.floor }) })
    }
  }

  // Each opened wall's opening, floor to top, and none of its own openings inside that stretch.
  const gaps: Opening[] = [...opened].map(([id, stretch], i) => ({
    id: `post:gap:${i + 1}`,
    wall: id,
    type: 'opening',
    offset: stretch.from,
    width: stretch.to - stretch.from,
    sill: 0,
    height: wallPeak(plan, byId.get(id)!),
  }))
  const inGap = (opening: Opening): boolean => {
    const gap = opened.get(opening.wall)
    return gap !== undefined && opening.offset < gap.to && opening.offset + opening.width > gap.from
  }
  return {
    ...plan,
    // A railing stays drawn; every other own edge becomes a dividing line the posts stand on.
    walls: plan.walls.map((wall) => (own.has(wall.id) && wall.virtual !== true && wall.railing !== true ? { ...wall, virtual: true } : wall)),
    openings: [...plan.openings.filter((opening) => !inGap(opening) && (!own.has(opening.wall) || byId.get(opening.wall)?.railing === true)), ...gaps],
    columns: [...(plan.columns ?? []), ...posts],
  }
}
