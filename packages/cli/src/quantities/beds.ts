/**
 * ARE-83: the beds of a plan, counted once, per room, per floor and for the whole plan, for the
 * flat mix's beds and the area per bed.
 *
 * - A bed item (furniture of kind `bed`) is one bed, whatever its size: a double bed is one bed,
 *   so a ward, a hotel floor or a student scheme counts as people count it.
 * - It is counted in the room that holds the middle of its footprint (`itemRoom`, as every count
 *   of the plan's items reads it); a bed in a zone (CNT-8) is counted in the room it is part of.
 * - A room with no bed drawn holds one bed per zone of it used as a bedroom, else one when it is
 *   used as a bedroom itself, so a plan drawn without furniture still has its beds.
 *
 * Grid's own way of counting what is drawn, citing no document, and saying nothing of how many
 * people a room may hold.
 *
 * Pure: a survey in, plain data out.
 */
import { indexPlan, itemRoom, roomShapes } from '@ongrid/floorplan/geometry'
import type { Survey } from './survey'

/** How a room's beds were counted: from the bed items in it, or from its use as a bedroom. */
export type BedsFrom = 'items' | 'bedrooms'

export interface RoomBeds {
  readonly id: string
  readonly floor: string
  readonly beds: number
  readonly from: BedsFrom
}

export interface PlanBeds {
  /** Each room that holds a bed, zones counted in their room, in the plan's order. */
  readonly rooms: readonly RoomBeds[]
  /** The same by room id; a zone's id gives its room's. */
  readonly byRoom: ReadonlyMap<string, RoomBeds>
  readonly floors: ReadonlyMap<string, number>
  /** All the beds, and how many of them came from the bed items and from bedrooms with none drawn. */
  readonly total: number
  readonly fromItems: number
  readonly fromBedrooms: number
}

/** The plan's beds, per room and in totals. */
export function planBeds(survey: Survey): PlanBeds {
  const plan = survey.plan
  const zoneOf = (id: string): string => survey.byId.get(id)?.facts.zoneOf ?? id
  const items = new Map<string, number>()
  const beds = (plan.items ?? []).filter((item) => item.kind === 'bed')
  if (beds.length > 0) {
    const shapes = roomShapes(indexPlan(plan))
    for (const item of beds) {
      const room = itemRoom(item, shapes)
      if (room === null) continue
      const id = zoneOf(room.id)
      items.set(id, (items.get(id) ?? 0) + 1)
    }
  }
  const zones = survey.rooms.filter((room) => room.facts.zoneOf !== undefined)
  const rooms: RoomBeds[] = []
  for (const room of survey.rooms) {
    if (room.facts.zoneOf !== undefined) continue
    const { id, floor } = room.facts
    const drawn = items.get(id) ?? 0
    if (drawn > 0) {
      rooms.push({ id, floor, beds: drawn, from: 'items' })
      continue
    }
    const bedroomZones = zones.filter((zone) => zone.facts.zoneOf === id && zone.facts.use === 'bedroom').length
    const byUse = bedroomZones > 0 ? bedroomZones : room.facts.use === 'bedroom' ? 1 : 0
    if (byUse > 0) rooms.push({ id, floor, beds: byUse, from: 'bedrooms' })
  }
  const byRoom = new Map(rooms.map((row) => [row.id, row] as const))
  for (const zone of zones) {
    const of = byRoom.get(zone.facts.zoneOf!)
    if (of !== undefined) byRoom.set(zone.facts.id, of)
  }
  const floors = new Map<string, number>()
  for (const row of rooms) floors.set(row.floor, (floors.get(row.floor) ?? 0) + row.beds)
  const sum = (from: BedsFrom): number => rooms.filter((row) => row.from === from).reduce((n, row) => n + row.beds, 0)
  const fromItems = sum('items')
  const fromBedrooms = sum('bedrooms')
  return { rooms, byRoom, floors, total: fromItems + fromBedrooms, fromItems, fromBedrooms }
}

/** The beds of some rooms, by id, each room once (a zone's beds are its room's). */
export function bedsIn(beds: PlanBeds, ids: readonly string[]): number {
  const seen = new Set<RoomBeds>()
  for (const id of ids) {
    const row = beds.byRoom.get(id)
    if (row !== undefined) seen.add(row)
  }
  return [...seen].reduce((n, row) => n + row.beds, 0)
}
