/**
 * LVL-40: a floor's slab that lies inside the storey of a floor below it.
 *
 * Floors that state their elevation (C5) may stand anywhere: a split-level house whose living
 * floor stands 1.35 m up, over half of a garage 2.60 m high, has the living floor's slab in the
 * garage's height. Nothing in the walls need show it (the garage's room may state its own height,
 * its walls may stop under the slab), so it is read from the rooms: a room of a lower floor of the
 * same building (CNT-6; the floors no building names together) is under the slab of an upper floor
 * when its shape overlaps the slab on plan by more than `stackShift` across (two halves of a split
 * level share a wall, and its strip is no overlap), and its top passes the upper floor's floor
 * level by more than `sameFloorLevel`. A room's top is its floor (its storey's floor level and its
 * own offset, LVL-7) plus its stated `height`, else its storey's clear height less that offset.
 * So walls stated floor to floor, into the slab, are not said: the slab reaches no further than its
 * own thickness into their storey. What is left under it is the room's clear height there: the
 * slab's underside less the room's floor.
 *
 * A void, open-air outdoor space and a stair or lift room are no rooms with a ceiling (the slab is
 * open over a stair or lift rising into it), and are left out.
 *
 * The check (`floor/slab-in-storey`, a warning on the upper floor) reads the slabs from each
 * floor's outline less its voids; a section reads them as built (`planEnvelope`) and draws each
 * such room up to the slab's underside. Pure, and never throws: a pair that cannot be cut is left
 * out.
 */

import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping'
import type { Floor, FloorPlan, PlanIndex, Room } from './plan'
import { indexPlan } from './plan'
import type { FloorSpaces } from './spaces'
import type { Issue } from './validate'
import { floorOf, planFloors } from './floors'
import { SLAB_THICKNESS, floorElevations, type BuildingElevations } from './elevations'
import { buildingOfFloor } from './buildings'
import { tryRoomShape } from './room'
import { roomFloorOffset } from './steps'
import { outdoorRoofed } from './outdoor'
import { roomZones } from './zones'
import { multiArea } from './polygons'
import { tolerance } from './tolerances'
import { metresText } from './rounding'
import { english, joined, name, num, said } from '../messages/say'
import { withSaid } from './issueWords'
import type { Vec2 } from './vec2'

/** One floor's slab: where its top stands, how thick it is, and its pieces on plan. */
export interface SlabOnPlan {
  readonly floor: string
  /** Its top, the floor's floor level, m from the datum. */
  readonly top: number
  readonly thickness: number
  readonly pieces: MultiPolygon
}

/** A room under the slab of a floor over it, inside its height. */
export interface RoomUnderSlab {
  readonly room: string
  /** What is left between the room's floor and the slab's underside, m; never below 0. */
  readonly clear: number
  /** The room's height without the slab: its stated height, else its storey's clear height less its offset. */
  readonly height: number
}

/** The slab of floor `over` inside the storey of floor `under`, and the rooms under it. */
export interface SlabInStorey {
  readonly over: string
  readonly under: string
  /** The slab's top (the floor level of `over`) and underside, m from the datum. */
  readonly top: number
  readonly underside: number
  /** The rooms of `under` under it, in plan order. */
  readonly rooms: readonly RoomUnderSlab[]
}

const asRing = (ring: readonly Vec2[]): Pair[] => [...ring.map((p): Pair => [p.x, p.y]), [ring[0]!.x, ring[0]!.y]]

/** A room's shape as one polygon with its holes; null when it does not close. */
function roomPolygon(room: Room, index: PlanIndex): Polygon | null {
  const shape = tryRoomShape(room, index)
  if (shape === null || shape.polygon.length < 3) return null
  return [asRing(shape.polygon), ...shape.holes.filter((h) => h.length >= 3).map(asRing)]
}

/** How wide a piece is across: the width of the strip with its area and the length of its edges. */
function widthOf(piece: Polygon): number {
  const area = multiArea([piece])
  let perimeter = 0
  for (const ring of piece) for (let i = 0; i + 1 < ring.length; i++) perimeter += Math.hypot(ring[i + 1]![0] - ring[i]![0], ring[i + 1]![1] - ring[i]![1])
  return (perimeter - Math.sqrt(Math.max(0, perimeter * perimeter - 16 * area))) / 4
}

/** Whether a room is one with a ceiling a slab can come down into. */
function hasCeiling(room: Room, zones: ReadonlyMap<string, unknown>): boolean {
  if (room.void === true || zones.has(room.id)) return false
  if (room.use === 'stair' || room.use === 'lift') return false
  return outdoorRoofed(room) !== false
}

/** The building each floor is in (CNT-6), or none when the list cannot be read. */
function buildingsByFloor(plan: FloorPlan): ReadonlyMap<string, string> {
  if ((plan.buildings ?? []).length === 0) return new Map()
  try {
    return buildingOfFloor(plan)
  } catch {
    return new Map()
  }
}

/**
 * Each pair of floors of one building where the upper floor's slab (from `slabs`) lies over rooms
 * of the lower floor, inside their height, in plan order of the upper floor then the lower one.
 */
export function slabsInStoreys(plan: FloorPlan, slabs: readonly SlabOnPlan[], elevations: BuildingElevations = floorElevations(plan), index: PlanIndex = indexPlan(plan)): SlabInStorey[] {
  try {
    return workOut(plan, slabs, elevations, index)
  } catch {
    return []
  }
}

function workOut(plan: FloorPlan, slabs: readonly SlabOnPlan[], elevations: BuildingElevations, index: PlanIndex): SlabInStorey[] {
  if (slabs.length === 0) return []
  const same = tolerance('sameFloorLevel')
  const across = tolerance('stackShift')
  const building = buildingsByFloor(plan)
  const zones = roomZones(index).zoneOf
  const floors = planFloors(plan)
  const roomsOn = new Map<string, Room[]>()
  for (const room of plan.rooms) {
    if (!hasCeiling(room, zones)) continue
    const floor = floorOf(room)
    roomsOn.set(floor, [...(roomsOn.get(floor) ?? []), room])
  }
  const shapes = new Map<string, Polygon | null>()
  const shapeOf = (room: Room): Polygon | null => {
    if (!shapes.has(room.id)) shapes.set(room.id, roomPolygon(room, index))
    return shapes.get(room.id)!
  }
  const found: SlabInStorey[] = []
  for (const upper of floors) {
    const slab = slabs.find((s) => s.floor === upper.id)
    if (slab === undefined || slab.pieces.length === 0 || !Number.isFinite(slab.top)) continue
    const underside = slab.top - slab.thickness
    for (const lower of floors) {
      if (lower.id === upper.id || (building.get(lower.id) ?? '') !== (building.get(upper.id) ?? '')) continue
      const storey = elevations.floors.get(lower.id)
      if (storey === undefined || !Number.isFinite(storey.floorLevel) || !(storey.floorLevel < slab.top - same)) continue
      const rooms: RoomUnderSlab[] = []
      for (const room of roomsOn.get(lower.id) ?? []) {
        const offset = roomFloorOffset(room)
        const stated = room.height !== undefined && Number.isFinite(room.height) && room.height > 0
        const height = stated ? room.height! : storey.clearHeight - offset
        const foot = storey.floorLevel + offset
        if (!(height > 0) || !(foot + height > slab.top + same) || !(foot < slab.top - same)) continue
        const shape = shapeOf(room)
        if (shape === null) continue
        let overlap: MultiPolygon
        try {
          overlap = polygonClipping.intersection([shape], slab.pieces)
        } catch {
          continue
        }
        if (!overlap.some((piece) => widthOf(piece) > across)) continue
        rooms.push({ room: room.id, clear: Math.max(0, underside - foot), height })
      }
      if (rooms.length > 0) found.push({ over: upper.id, under: lower.id, top: slab.top, underside, rooms })
    }
  }
  return found
}

/** The slab a floor stands on, for the check: its outline less its voids, at its floor level. */
function slabFromOutline(plan: FloorPlan, floor: Floor, outline: FloorSpaces['outline'], elevations: BuildingElevations, index: PlanIndex): SlabOnPlan | null {
  const storey = elevations.floors.get(floor.id)
  if (storey === undefined) return null
  let pieces: MultiPolygon = outline.filter((piece) => piece.length > 0 && piece[0]!.length >= 3).map((piece): Polygon => piece.map(asRing))
  if (pieces.length === 0) return null
  const voids = plan.rooms
    .filter((room) => room.void === true && floorOf(room) === floor.id)
    .map((room) => roomPolygon(room, index))
    .filter((p): p is Polygon => p !== null)
  if (voids.length > 0) pieces = polygonClipping.difference(pieces, ...voids.map((v) => [v]))
  const thickness = floor.slab !== undefined && Number.isFinite(floor.slab) && floor.slab >= 0 ? floor.slab : SLAB_THICKNESS
  return { floor: floor.id, top: storey.floorLevel, thickness, pieces }
}

/** The most rooms one line names; the rest are counted. */
const NAMED = 3

/**
 * `floor/slab-in-storey`: one warning on the upper floor of each pair `slabsInStoreys` finds, the
 * slabs read from the floors' outlines (`spaces`). Only when some floor states its elevation: by
 * `level` alone each floor stands on the floors below it.
 */
export function slabInStoreyIssues(plan: FloorPlan, spaces: readonly FloorSpaces[], index: PlanIndex = indexPlan(plan)): Issue[] {
  try {
    const floors = planFloors(plan)
    if (floors.length < 2 || !floors.some((f) => f.elevation !== undefined && Number.isFinite(f.elevation))) return []
    const elevations = floorElevations(plan)
    const slabs: SlabOnPlan[] = []
    for (const s of spaces) {
      const floor = floors.find((f) => f.id === s.floor)
      if (floor === undefined) continue
      try {
        const slab = slabFromOutline(plan, floor, s.outline, elevations, index)
        if (slab !== null) slabs.push(slab)
      } catch {
        continue
      }
    }
    const byId = new Map(floors.map((f) => [f.id, f] as const))
    const rooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
    const at = (value: number) => num(metresText(value))
    return slabsInStoreys(plan, slabs, elevations, index).map((pair) => {
      const over = byId.get(pair.over)!
      const under = byId.get(pair.under)!
      const named = pair.rooms.slice(0, NAMED).map((r) =>
        said('issue.part.slabInStorey.room', { room: name(rooms.get(r.room)?.name || r.room), clear: at(r.clear), height: at(r.height) })
      )
      const extra = pair.rooms.length - NAMED
      const more = extra > 0 ? said(extra === 1 ? 'issue.part.slabInStorey.more.one' : 'issue.part.slabInStorey.more.many', { count: extra }) : ''
      const sentence = said('issue.floor/slab-in-storey', {
        over: name(over.name || over.id),
        under: name(under.name || under.id),
        level: at(pair.top),
        underside: at(pair.underside),
        rooms: joined(named, 'join.semicolon'),
        more
      })
      return withSaid({ entity: 'floor', id: over.id, code: 'floor/slab-in-storey', severity: 'warning', message: english(sentence) }, sentence)
    })
  } catch {
    return []
  }
}
