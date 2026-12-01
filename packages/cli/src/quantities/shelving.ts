/**
 * CNT-68: the shelf metres the plan's shelving gives, counted once, per run and in totals per
 * room, per zone (CNT-8), per floor and for the whole plan: each run's length times its shelves
 * times its sides (`itemShelving`). Every item that states its shelves is counted, a run of
 * shelving or any other unit; a run of shelving that states none is named, never read as none.
 *
 * Each run's room is the one that holds the middle of its footprint, as every count of the plan's
 * items reads it (`itemRoom`); its zone the zone of that room holding the same point. Grid's own
 * count of what is drawn, citing no document.
 *
 * Pure: a survey in, plain data out.
 */
import { floorOf, indexPlan, isItemKind, itemRoom, itemShelving, pointInPolygon, roomShapes, validatePlan } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said, type Value } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Survey } from './survey'
import { lengthText } from './units'

/** One run's share of the count. */
export interface ShelvingRow {
  readonly id: string
  readonly kind: string
  readonly floor: string
  /** The room that holds the middle of its footprint, or null. */
  readonly room: string | null
  /** The zone of that room that holds it, or null. */
  readonly zone: string | null
  /** The run's length, its width, in metres. */
  readonly length: number
  readonly shelves: number
  readonly sides: 1 | 2
  /** Whether its sides were stated, or read as one. */
  readonly sidesStated: boolean
  /** Its shelf metres. */
  readonly metres: number
}

export interface ShelvingTotal {
  /** Shelf metres. */
  readonly metres: number
  /** How many runs give them. */
  readonly runs: number
}

export interface ShelvingPlace extends ShelvingTotal {
  readonly id: string
  readonly floor: string
}

export interface Shelving {
  /** Every item that states its shelves, in the plan's order. */
  readonly rows: readonly ShelvingRow[]
  /** Per room, its zones' runs included; every room of the plan, none left out. */
  readonly rooms: ReadonlyMap<string, ShelvingPlace>
  /** Per zone, only its own runs. */
  readonly zones: ReadonlyMap<string, ShelvingPlace>
  readonly floors: ReadonlyMap<string, ShelvingTotal>
  readonly plan: ShelvingTotal
  /** How many runs stand in no room, counted in the floor's and the plan's totals only. */
  readonly outside: number
  /** The runs of shelving that state no shelves, by id: not counted. */
  readonly unstated: readonly string[]
}

type Tally = { metres: number; runs: number }

const add = (to: Tally, row: ShelvingRow): void => {
  to.metres += row.metres
  to.runs += 1
}

/** The plan's shelf metres, per run and in totals. Items the checks hold back are left out, as every count of the items does. */
export function planShelving(survey: Survey): Shelving {
  const plan = survey.plan
  const items = plan.items ?? []
  const zones = survey.rooms.filter((room) => room.facts.zoneOf !== undefined && room.polygon.length >= 3)
  const rows: ShelvingRow[] = []
  const unstated: string[] = []
  if (items.length > 0) {
    const index = indexPlan(plan)
    const { broken } = validatePlan(plan, index)
    const shapes = roomShapes(index, broken)
    for (const item of items) {
      if (broken.has(item.id) || !isItemKind(item.kind)) continue
      const shelving = itemShelving(item)
      if (shelving === null) {
        if (item.kind === 'shelving') unstated.push(item.id)
        continue
      }
      const room = itemRoom(item, shapes)?.id ?? null
      const at = { x: item.at[0], y: item.at[1] }
      const zone = room === null ? null : (zones.find((z) => z.facts.zoneOf === room && pointInPolygon(at, z.polygon, z.holes))?.facts.id ?? null)
      rows.push({ id: item.id, kind: item.kind, floor: floorOf(item), room, zone, ...shelving })
    }
  }
  const place = (id: string, floor: string): ShelvingPlace & Tally => ({ id, floor, metres: 0, runs: 0 })
  const rooms = new Map(plan.rooms.filter((r) => survey.byId.get(r.id)?.facts.zoneOf === undefined).map((r) => [r.id, place(r.id, floorOf(r))] as const))
  const zoneTotals = new Map(zones.map((z) => [z.facts.id, place(z.facts.id, floorOf(z.facts))] as const))
  const floors = new Map<string, Tally>()
  const all: Tally = { metres: 0, runs: 0 }
  let outside = 0
  for (const row of rows) {
    add(all, row)
    const floor = floors.get(row.floor) ?? { metres: 0, runs: 0 }
    add(floor, row)
    floors.set(row.floor, floor)
    const room = row.room === null ? undefined : rooms.get(row.room)
    if (room === undefined) outside += 1
    else add(room, row)
    if (row.zone !== null) add(zoneTotals.get(row.zone)!, row)
  }
  return { rows, rooms, zones: zoneTotals, floors, plan: all, outside, unstated }
}

// ---------------------------------------------------------------------------------------------
// The answer of grid_measure what=shelving

/** The rule every answer of the count states. */
export const SHELVING_RULE = english(said('shelving.rule'))

export interface ShelvingAnswer {
  readonly lines: string[]
  readonly data: Record<string, unknown>
}

/** The most rooms listed in the answer's text; the data holds them all. */
const ROOMS_LISTED = 60

/** The count as an answer: the plan's, each floor's, each room's that holds any and its zones'; or one room's (or zone's) with its runs. */
export function shelvingAnswer(survey: Survey, display: Display, roomId?: string): ShelvingAnswer {
  const counted = planShelving(survey)
  const nameOf = (id: string): string => {
    const called = survey.plan.rooms.find((r) => r.id === id)?.name.trim() ?? ''
    return called === '' ? id : called
  }
  const metres = (m: number): string => lengthText(m, display)
  const runs = (n: number): Said => (n === 1 ? said('shelving.runs.one') : said('shelving.runs.many', { count: n }))
  const zoneList = (zones: readonly ShelvingPlace[]): Value => joined(zones.map((z) => said('shelving.zone', { zone: name(nameOf(z.id)), metres: metres(z.metres) })), 'join.semicolon')
  const placeData = (p: ShelvingPlace) => ({ id: p.id, name: nameOf(p.id), floor: p.floor, metres: p.metres, runs: p.runs })
  const lines: string[] = []
  const tail = (): void => {
    if (counted.unstated.length > 0) lines.push(english(said('shelving.unstated', { items: joined(counted.unstated.slice(0, ROOMS_LISTED).map((id) => name(id)), 'join.comma') })))
  }
  if (roomId !== undefined) {
    const zone = counted.zones.has(roomId)
    const total: ShelvingPlace = counted.zones.get(roomId) ?? counted.rooms.get(roomId) ?? { id: roomId, floor: floorOf(survey.plan.rooms.find((r) => r.id === roomId) ?? {}), metres: 0, runs: 0 }
    const rows = counted.rows.filter((row) => (zone ? row.zone === roomId : row.room === roomId))
    lines.push(english(said(zone ? 'shelving.one.zone' : 'shelving.one', { room: name(nameOf(roomId)), metres: metres(total.metres), runs: runs(total.runs) })))
    for (const row of rows.slice(0, ROOMS_LISTED)) {
      const sides = row.sides === 2 ? said('shelving.sides.two') : row.sidesStated ? said('shelving.sides.one') : said('shelving.sides.read')
      const shelves = row.shelves === 1 ? said('shelving.shelves.one') : said('shelving.shelves.many', { count: row.shelves })
      lines.push(english(said('shelving.item', { item: name(row.id), length: metres(row.length), shelves, sides, metres: metres(row.metres) })))
    }
    const zones = zone ? [] : [...counted.zones.values()].filter((z) => survey.byId.get(z.id)?.facts.zoneOf === roomId)
    if (zones.length > 0) lines.push(english(said('shelving.one.zones', { zones: zoneList(zones) })))
    tail()
    return { lines, data: { room: placeData(total), zones: zones.map(placeData), items: rows, unstated: counted.unstated } }
  }
  lines.push(english(counted.rows.length === 0 ? said('shelving.plan.none') : said('shelving.plan', { metres: metres(counted.plan.metres), runs: runs(counted.plan.runs) })))
  const rooms = [...counted.rooms.values()].filter((r) => r.runs > 0)
  const zones = [...counted.zones.values()].filter((z) => z.runs > 0)
  let listed = 0
  for (const [floor, total] of counted.floors) {
    if (counted.floors.size > 1) lines.push(english(said('shelving.floor', { floor: name(floor), metres: metres(total.metres), runs: runs(total.runs) })))
    for (const room of rooms.filter((r) => r.floor === floor)) {
      if (listed >= ROOMS_LISTED) break
      listed += 1
      const own = zones.filter((z) => survey.byId.get(z.id)?.facts.zoneOf === room.id)
      const values = { room: name(nameOf(room.id)), metres: metres(room.metres), runs: runs(room.runs) }
      lines.push(english(own.length === 0 ? said('shelving.room', values) : said('shelving.room.zones', { ...values, zones: zoneList(own) })))
    }
  }
  if (rooms.length > listed) lines.push(english(said('shelving.more', { count: rooms.length - listed })))
  if (counted.outside > 0) lines.push(english(said('shelving.outside', { runs: runs(counted.outside) })))
  tail()
  return {
    lines,
    data: {
      plan: counted.plan,
      floors: [...counted.floors.entries()].map(([floor, t]) => ({ floor, ...t })),
      rooms: rooms.map(placeData),
      zones: zones.map((z) => ({ ...placeData(z), of: survey.byId.get(z.id)?.facts.zoneOf ?? null })),
      items: counted.rows,
      outside: counted.outside,
      unstated: counted.unstated,
    },
  }
}
