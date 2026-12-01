/**
 * Parking bays against what stands round them (ARE-118): a bay reaching into the solid of a wall,
 * standing on a column, standing in front of a door or a doorless opening, standing in a room that
 * is not for parking, or standing outside the car park. Each is worth a look: the bay is still
 * drawn and counted, and the line names the other part in `hits` and says by how much.
 *
 * A bay against a wall's face or a column, within `bayClash`, is how one is drawn to it, and is not
 * named. A bay in an opening's hole is not in the wall: the doorway check says it. A garage or
 * roller door is the way into the bay behind it, so a bay square to such a door and wholly within
 * its width is not named in front of it. A room's use is read only when the plan states one other
 * than `other`; a bay in no room is named only on a floor with a parking room, so a bay on a
 * house's drive is ordinary. Curved and virtual walls are not looked at.
 *
 * Its own file, not `parking.ts`: it reads the rooms, the walls, the openings and the columns,
 * which the bays' own checks do not.
 *
 * Pure: a plan in, issues out.
 */

import type { Bay, Column, Room } from '../types/floorplan'
import type { FloorPlan, Opening, PlanIndex, Wall } from './plan'
import type { Issue } from './validate'
import { bayFootprint, baySaid, soundBays } from './parking'
import { columnFloorIds, columnFootprint, columnSaid, soundColumns } from './columns'
import { convexPenetration, roomShapes } from './items'
import { convexOverlap } from './use'
import { wallFloorIds } from './through'
import { isCurved, wallAxis, wallPlanSlices } from './wall'
import { floorOf, planFloors } from './floors'
import { pointInPolygon } from './innerPoint'
import { siteThing } from './plot'
import type { RoomShape } from './room'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import type { Vec2 } from './vec2'
import { add, area, dot, scale, signedArea, sub } from './vec2'
import { english, name, num, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'

const note = (id: string, code: string, sentence: Said, hit?: string): Issue =>
  withSaid({ entity: 'plan', id, code, message: english(sentence), severity: 'warning', ...(hit === undefined ? {} : { hits: [hit] }) }, sentence)

const m = (value: number) => num(metresText(value))

interface Box {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function boxOf(points: readonly Vec2[], grow = 0): Box {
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
  return { minX: minX - grow, minY: minY - grow, maxX: maxX + grow, maxY: maxY + grow }
}

const meet = (a: Box, b: Box): boolean => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY

/** The room a bay stands in: the smallest room of its floor that holds its middle, or null. */
export function bayRoom(bay: Pick<Bay, 'at' | 'floor'>, rooms: readonly { readonly room: Room; readonly shape: RoomShape }[]): Room | null {
  const at = { x: bay.at[0], y: bay.at[1] }
  const floor = floorOf(bay)
  let best: { room: Room; area: number } | null = null
  for (const { room, shape } of rooms) {
    if (floorOf(room) !== floor) continue
    if (!pointInPolygon(at, shape.polygon, shape.holes)) continue
    const size = area(shape.polygon)
    if (best === null || size < best.area) best = { room, area: size }
  }
  return best?.room ?? null
}

/** A straight wall with material on a floor, ready to test bays against. */
interface SolidWall {
  readonly wall: Wall
  readonly floors: readonly string[]
  readonly box: Box
  readonly slices: readonly Vec2[][]
  readonly openings: readonly Opening[]
}

/**
 * The bays' warnings against the walls, columns, doorways and rooms of the plan (ARE-118). Parts
 * the drawing's checks left out (`broken`) are skipped; the lines come bay by bay, in the plan's
 * order, each bay's walls first, then columns, doorways and its room.
 */
export function bayPlaceIssues(plan: FloorPlan, index: PlanIndex, broken: ReadonlySet<string>): Issue[] {
  const bays = soundBays(plan)
  if (bays.length === 0) return []
  const clash = tolerance('bayClash')
  const depth = limit('bayDoorwayDepth')
  const walls: SolidWall[] = plan.walls.flatMap((wall) => {
    if (broken.has(wall.id) || wall.virtual === true || isCurved(wall) || !(wall.thickness > 0)) return []
    if (Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) <= tolerance('noLength')) return []
    const openings = plan.openings.filter((opening) => opening.wall === wall.id && !broken.has(opening.id))
    const slices = wallPlanSlices(wall, openings)
    return [{ wall, floors: wallFloorIds(plan, wall), box: boxOf(slices.flat(), depth + wall.thickness), slices, openings }]
  })
  const columns = soundColumns(plan).map((column) => {
    const footprint = columnFootprint(column)
    return { column, footprint, box: boxOf(footprint), floors: columnFloorIds(plan, column) }
  })
  const shapes = roomShapes(index, broken)
  const parkingFloors = new Set(shapes.filter(({ room }) => room.use === 'parking').map(({ room }) => floorOf(room)))
  const ground = (planFloors(plan).find((floor) => floor.level === 0) ?? planFloors(plan)[0])?.id
  const siteParking = (plan.site?.things ?? []).filter((thing) => thing.kind === 'parking').flatMap((thing) => siteThing(thing)?.rings ?? [])

  const issues: Issue[] = []
  for (const bay of bays) {
    const floor = floorOf(bay)
    const footprint = bayFootprint(bay)
    const box = boxOf(footprint)
    const noun = baySaid(bay)
    const here = walls.filter((w) => w.floors.includes(floor) && meet(w.box, box))
    for (const { wall, slices } of here) {
      const reach = Math.max(0, ...slices.filter((slice) => meet(boxOf(slice), box)).map((slice) => convexPenetration(footprint, slice)))
      if (reach <= clash) continue
      issues.push(note(bay.id, 'plan/bay-in-wall', said('issue.plan/bay-in-wall', { bay: noun, depth: m(reach), wall: name(wall.id) }), wall.id))
    }
    for (const { column, footprint: foot, box: columnBox, floors } of columns) {
      if (!floors.includes(floor) || !meet(columnBox, box)) continue
      const reach = convexPenetration(footprint, foot)
      if (reach <= clash) continue
      issues.push(note(bay.id, 'plan/bay-on-column', said('issue.plan/bay-on-column', { bay: noun, column: columnSaid(column as Column), depth: m(reach) }), column.id))
    }
    for (const { wall, openings } of here) {
      for (const opening of openings) {
        if (opening.type === 'window') continue
        const covered = coveredWidth(wall, opening, footprint, depth)
        if (covered <= clash) continue
        if (servesBay(wall, opening, bay, footprint)) continue
        const sentence = said(`issue.plan/bay-blocks-doorway.${opening.type === 'door' ? 'door' : 'opening'}`, { bay: noun, opening: name(opening.id), covered: m(covered), width: m(opening.width), depth: m(depth) })
        issues.push(note(bay.id, 'plan/bay-blocks-doorway', sentence, opening.id))
      }
    }
    const room = bayRoom(bay, shapes)
    if (room !== null) {
      if (room.use !== undefined && room.use !== 'parking' && room.use !== 'other') {
        issues.push(note(bay.id, 'plan/bay-in-room', said('issue.plan/bay-in-room', { bay: noun, room: name(room.name), use: room.use }), room.id))
      }
    } else if (parkingFloors.has(floor)) {
      const at = { x: bay.at[0], y: bay.at[1] }
      const onSiteParking = floor === ground && siteParking.some((ring) => pointInPolygon(at, ring))
      if (!onSiteParking) issues.push(note(bay.id, 'plan/bay-outside-rooms', said('issue.plan/bay-outside-rooms', { bay: noun, floor: name(floor) })))
    }
  }
  return issues
}

/**
 * How much of an opening's hole a bay stands in front of: the stretch along the wall that its
 * footprint covers within `depth` of the hole, on either face, joined where the two faces' overlap.
 */
function coveredWidth(wall: Wall, opening: Opening, footprint: readonly Vec2[], depth: number): number {
  const axis = wallAxis(wall)
  const half = wall.thickness / 2
  const from = opening.offset
  const to = opening.offset + opening.width
  let low = Infinity
  let high = -Infinity
  for (const side of [1, -1] as const) {
    const out = scale(axis.normal, side * half)
    const far = scale(axis.normal, side * (half + depth))
    const a = add(axis.start, scale(axis.dir, from))
    const b = add(axis.start, scale(axis.dir, to))
    const zone = [add(a, out), add(b, out), add(b, far), add(a, far)]
    const part = convexOverlap(footprint, signedArea(zone) < 0 ? zone.reverse() : zone)
    if (part.length < 3 || Math.abs(signedArea(part)) < tolerance('noArea')) continue
    for (const p of part) {
      const s = dot(sub(p, axis.start), axis.dir)
      low = Math.min(low, s)
      high = Math.max(high, s)
    }
  }
  if (!(high > low)) return 0
  return Math.max(0, Math.min(to, high) - Math.max(from, low))
}

/**
 * A garage or roller door is the way into the bay behind it: a bay whose length runs square to the
 * door's wall and whose width lies within the hole.
 */
function servesBay(wall: Wall, opening: Opening, bay: Bay, footprint: readonly Vec2[]): boolean {
  if (opening.type !== 'door' || (opening.kind !== 'garage' && opening.kind !== 'roller')) return false
  const axis = wallAxis(wall)
  const turn = ((bay.turn ?? 0) * Math.PI) / 180
  const along = { x: -Math.sin(turn), y: Math.cos(turn) }
  if (Math.abs(dot(along, axis.dir)) > tolerance('squareCorner')) return false
  const clash = tolerance('bayClash')
  return footprint.every((p) => {
    const s = dot(sub(p, axis.start), axis.dir)
    return s >= opening.offset - clash && s <= opening.offset + opening.width + clash
  })
}
