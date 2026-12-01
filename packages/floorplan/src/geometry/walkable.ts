/**
 * ARE-117: the walkable floor of a storey, as polygons in plan metres: the rooms' floors joined
 * through the doors, doorless openings and dividing lines a person passes, less the solid walls
 * and the footprints of the fixtures, furniture and columns standing on the floor.
 *
 * The floor is read as the way-out check reads it (`planForFloor`, `drawable`), and the ways
 * between rooms are `floorGraph`'s links, so a door too narrow, too high, blocked by an item,
 * between two levels or between two homes joins nothing, as no route goes through it. Each link
 * adds the wall's slice across its hole. The solid runs of every wall are cut from the joined
 * floor (so a room inside a room keeps its walls), then the obstacles: every item but one that
 * lies underfoot (a rug), stands at a point or hangs above the cut, and every sound column.
 *
 * For a 3D file the floor is split back into patches, each at the level a person stands on there:
 * each room's part at its floor offset, smallest room first so a room inside another is its own,
 * and each doorway's at the lower of the two rooms it joins.
 *
 * Nothing here keeps a clearance from walls or items, takes a door's leaf or swing, or joins one
 * floor to another by its stairs: the floor is to the faces, as the plan draws them.
 */

import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping'
import type { FloorPlan, Opening, Wall } from './plan'
import { indexPlan, openingsOf } from './plan'
import { floorOf, planFloors, planForFloor } from './floors'
import { drawable } from './rules/check'
import { floorGraph } from './rules/graph'
import { isRaised, itemFootprint, roomShapes } from './items'
import { isItemKind, isPointKind, liesUnderfoot } from './itemKinds'
import { columnFootprint, columnsOnFloor, soundColumn } from './columns'
import { roomFloorOffset } from './steps'
import { roomZones } from './zones'
import { wallLength, wallPlanSlices, wallSlicePolygon } from './wall'
import { boxOfRings, cutOutline, inPieces, multiArea, pointInside, polygonArea, ringOf } from './polygons'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** One connected piece of walkable floor: its outline, its holes, its area and the rooms it reaches. */
export interface WalkablePiece {
  /** Counter-clockwise, in plan metres, with no point repeated. */
  readonly outline: readonly Vec2[]
  /** Clockwise: the walls, items and columns standing inside the piece. */
  readonly holes: readonly (readonly Vec2[])[]
  /** Square metres. */
  readonly area: number
  /** The rooms whose floor is part of it, by id, in plan order. */
  readonly rooms: readonly string[]
}

/** A patch of walkable floor at one level, above the floor's own level, for a 3D file. */
export interface WalkablePatch {
  /** The room it is in, or the door, opening or dividing line it is the doorway of. */
  readonly of: string
  /** Metres above the storey's floor level: the room's floor offset. */
  readonly level: number
  readonly pieces: MultiPolygon
}

export interface WalkableFloor {
  readonly floor: string
  /** Largest first. */
  readonly pieces: readonly WalkablePiece[]
  /** Square metres, every piece together. */
  readonly area: number
  /** The doors, doorless openings and dividing lines the floor is joined through, by id. */
  readonly joins: readonly string[]
  /** The items and columns standing on the floor, by id, and the floor they take off it in square metres. */
  readonly takenOff: { readonly items: readonly string[]; readonly columns: readonly string[]; readonly area: number }
  /** Rooms on the floor whose outline cannot be drawn, so nothing of them is walkable here. */
  readonly roomsLeftOut: readonly string[]
  /** True when the polygons could not be worked out at all: the floor then has no piece. */
  readonly failed: boolean
  readonly patches: readonly WalkablePatch[]
}

/** What on a storey takes floor from a walker: its items standing on the floor, and its sound columns. */
function obstaclesOf(plan: FloorPlan, storey: FloorPlan, floorId: string): { items: { id: string; ring: Pair[] }[]; columns: { id: string; ring: Pair[] }[] } {
  const items = (storey.items ?? [])
    .filter((item) => floorOf(item) === floorId && isItemKind(item.kind) && !liesUnderfoot(item.kind) && !isPointKind(item.kind) && !isRaised(item))
    .map((item) => ({ id: item.id, ring: ringOf(itemFootprint(item)) }))
  const columns = columnsOnFloor(plan, floorId)
    .filter((column) => soundColumn(column))
    .map((column) => ({ id: column.id, ring: ringOf(columnFootprint(column)) }))
  return { items, columns }
}

/** The wall's slice across what a link passes: an opening's hole, or the whole of a dividing line with a thickness. */
function doorwayOf(wall: Wall, opening: Opening | undefined): Polygon | null {
  const length = wallLength(wall)
  const from = opening === undefined ? 0 : Math.max(0, opening.offset)
  const to = opening === undefined ? length : Math.min(length, opening.offset + opening.width)
  if (to - from <= tolerance('noLength') || wall.thickness <= tolerance('noLength')) return null
  return [ringOf(wallSlicePolygon(wall, from, to))]
}

const asRings = (pieces: MultiPolygon): { outline: Vec2[]; holes: Vec2[][] }[] =>
  pieces.map((polygon) => {
    const points = (ring: readonly Pair[]): Vec2[] => {
      const open = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1] ? ring.slice(0, -1) : ring
      return open.map(([x, y]) => ({ x, y }))
    }
    return { outline: points(polygon[0]!), holes: polygon.slice(1).map(points) }
  })

/** A point well inside a patch, to find the piece it belongs to. */
const insideOf = (polygon: Polygon): Vec2 => pointInside(polygon, boxOfRings(polygon))

/** The walkable floor of one storey of the plan (`floorId`), read from the whole plan. */
export function walkableFloor(plan: FloorPlan, floorId: string): WalkableFloor {
  const { storey, leftOut } = drawable(planForFloor(plan, floorId))
  const index = indexPlan(storey)
  const shapes = roomShapes(index, leftOut.rooms).filter(({ room }) => floorOf(room) === floorId)
  const drawn = new Set(shapes.map(({ room }) => room.id))
  const zones = roomZones(index)
  const roomsLeftOut = storey.rooms.filter((room) => floorOf(room) === floorId && !drawn.has(room.id) && !zones.zoneOf.has(room.id)).map((room) => room.id)
  const graph = floorGraph(storey, leftOut.rooms)
  const wallsById = new Map(storey.walls.map((wall) => [wall.id, wall] as const))
  const openingsById = new Map(storey.openings.map((opening) => [opening.id, opening] as const))
  const roomsById = new Map(storey.rooms.map((room) => [room.id, room] as const))

  const floorOfRoom = (shape: (typeof shapes)[number]['shape']): Polygon => [ringOf(shape.polygon), ...shape.holes.map(ringOf)]
  const doorways: { id: string; rooms: readonly [string, string]; polygon: Polygon }[] = []
  for (const link of graph.links) {
    if (!drawn.has(link.rooms[0]) || !drawn.has(link.rooms[1])) continue
    const opening = openingsById.get(link.via)
    const wall = wallsById.get(opening === undefined ? link.via : opening.wall)
    if (wall === undefined) continue
    const polygon = doorwayOf(wall, opening)
    if (polygon !== null) doorways.push({ id: link.via, rooms: link.rooms, polygon })
  }
  const joins = [...new Set(graph.links.filter((l) => drawn.has(l.rooms[0]) && drawn.has(l.rooms[1])).map((l) => l.via))].sort()
  const solid: Polygon[] = storey.walls.flatMap((wall) => wallPlanSlices(wall, openingsOf(index, wall.id)).map((slice): Polygon => [ringOf(slice)]))
  const { items, columns } = obstaclesOf(plan, storey, floorId)
  const obstacles: Polygon[] = [...items, ...columns].map((o): Polygon => [o.ring])

  const failure: WalkableFloor = { floor: floorId, pieces: [], area: 0, joins, takenOff: { items: [], columns: [], area: 0 }, roomsLeftOut, failed: true, patches: [] }
  if (shapes.length === 0) return { ...failure, failed: false }
  const joined = cutOutline('union', [], [...shapes.map(({ shape }) => floorOfRoom(shape)), ...doorways.map((d) => d.polygon)])
  const open = joined === null ? null : cutOutline('difference', joined, solid)
  const walkable = open === null ? null : cutOutline('difference', open, obstacles)
  if (open === null || walkable === null) return failure

  // What actually stands on the floor, and how much it takes.
  const standing = (list: readonly { id: string; ring: Pair[] }[]): string[] =>
    list.filter((o) => (cutOutline('intersection', open, [[o.ring]]) ?? []).length > 0).map((o) => o.id).sort()
  const takenOff = { items: standing(items), columns: standing(columns), area: Math.max(0, multiArea(open) - multiArea(walkable)) }

  // The patches, each at its level: rooms smallest first, then each doorway at its lower room's level.
  const patches: WalkablePatch[] = []
  let claimed: MultiPolygon = []
  const claim = (of: string, level: number, area: Polygon): void => {
    const own = cutOutline('intersection', walkable, [area])
    const left = own === null ? null : claimed.length === 0 ? own : cutOutline('difference', own, [claimed])
    if (left === null || left.length === 0) return
    patches.push({ of, level, pieces: left })
    claimed = cutOutline('union', claimed, [left]) ?? [...claimed, ...left]
  }
  const bySize = [...shapes].sort((a, b) => polygonArea(floorOfRoom(a.shape)) - polygonArea(floorOfRoom(b.shape)))
  for (const { room, shape } of bySize) claim(room.id, roomFloorOffset(room), floorOfRoom(shape))
  for (const doorway of doorways) {
    const levels = doorway.rooms.map((id) => roomFloorOffset(roomsById.get(id)!))
    claim(doorway.id, Math.min(...levels), doorway.polygon)
  }

  // Each piece with the rooms whose patch lies in it, largest first.
  const roomOrder = new Map(storey.rooms.map((room, i) => [room.id, i] as const))
  const pieces = walkable
    .map((polygon): WalkablePiece => {
      const rooms = patches
        .filter((patch) => drawn.has(patch.of) && patch.pieces.some((p) => inPieces([polygon], insideOf(p))))
        .map((patch) => patch.of)
        .sort((a, b) => roomOrder.get(a)! - roomOrder.get(b)!)
      const [rings] = asRings([polygon])
      return { outline: rings!.outline, holes: rings!.holes, area: polygonArea(polygon), rooms }
    })
    .sort((a, b) => b.area - a.area)
  return { floor: floorId, pieces, area: multiArea(walkable), joins, takenOff, roomsLeftOut, failed: false, patches }
}

/** The walkable floor of every floor of the plan, lowest first as the plan lists them. */
export function planWalkable(plan: FloorPlan): WalkableFloor[] {
  return planFloors(plan).map((floor) => walkableFloor(plan, floor.id))
}
