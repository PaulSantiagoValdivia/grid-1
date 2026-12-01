/**
 * CNT-71: seating sets. A chair or a stool drawn at a table, a desk or a counter belongs to it,
 * so the table and its chairs, or the bar and its stools, are read as one placement:
 *
 * - a seat belongs to the nearest table, desk or counter (its host) on its floor whose footprint
 *   stands within `seatAtTable` of its own, the reach the seats count takes for a cover. Which way
 *   the seat is turned is not read: a chair is often drawn unturned. A tie goes to the host first
 *   in the plan.
 * - the clear floor a host keeps is measured from the outer edge of its seats on that side
 *   (`setClearanceZones`), so a bar's clear floor starts behind its stools.
 *
 * The membership is read from the drawing, as the cover count reads it; the plan states nothing.
 * The module takes the footprints and the zones from its caller (`items.ts`), so it imports
 * nothing of the items. Pure: items in, sets out.
 */
import type { Item } from '../types/floorplan'
import type { Vec2 } from './vec2'
import { floorOf } from './floors'
import { pointInPolygon } from './innerPoint'
import { tolerance } from './tolerances'

/** The kinds that are a seat at a table: one person's, set out round it. */
export const SET_SEAT_KINDS: readonly string[] = ['chair', 'stool']
/** The kinds a seat is set out at. */
export const SET_HOST_KINDS: readonly string[] = ['table', 'desk', 'counter']

/** One table, desk or counter with the seats at it, each by id, the seats in the plan's order. */
export interface SeatingSet {
  readonly host: string
  readonly seats: readonly string[]
}

/** The sets of a plan's items, and each seat's host by id. */
export interface SeatingSets {
  readonly sets: readonly SeatingSet[]
  readonly hostOf: ReadonlyMap<string, string>
}

/** An item with its footprint, as the caller worked it out. */
export interface SetEntry {
  readonly item: Item
  readonly footprint: readonly Vec2[]
}

/** The least distance from a point to a segment. */
function pointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** The least distance between two footprints: 0 when they touch or overlap. */
export function footprintGap(a: readonly Vec2[], b: readonly Vec2[]): number {
  if (a.some((p) => pointInPolygon(p, b)) || b.some((p) => pointInPolygon(p, a))) return 0
  let least = Infinity
  for (const [ring, other] of [[a, b], [b, a]] as const) {
    for (const p of ring) {
      for (let j = 0; j < other.length; j++) least = Math.min(least, pointToSegment(p, other[j]!, other[(j + 1) % other.length]!))
    }
  }
  return least
}

/** An item's middle and its two directions: across its width (to its right) and to its front. */
function axes(item: Pick<Item, 'at' | 'turn'>): { at: Vec2; across: Vec2; front: Vec2 } {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return { at: { x: item.at[0], y: item.at[1] }, across: { x: cos, y: sin }, front: { x: -sin, y: cos } }
}

/**
 * Every seating set of the items given: each seat with the host it stands at. The caller leaves
 * out what is not on the floor (an item hung above the cut).
 */
export function seatingSets(entries: readonly SetEntry[]): SeatingSets {
  const hosts = entries.filter((e) => SET_HOST_KINDS.includes(e.item.kind))
  const reach = tolerance('seatAtTable')
  const hostOf = new Map<string, string>()
  const seatsOf = new Map<string, string[]>()
  for (const seat of entries) {
    if (!SET_SEAT_KINDS.includes(seat.item.kind)) continue
    const floor = floorOf(seat.item)
    let best: { id: string; gap: number } | null = null
    for (const host of hosts) {
      if (floorOf(host.item) !== floor) continue
      const gap = footprintGap(seat.footprint, host.footprint)
      if (gap > reach || (best !== null && gap >= best.gap)) continue
      best = { id: host.item.id, gap }
    }
    if (best === null) continue
    hostOf.set(seat.item.id, best.id)
    seatsOf.set(best.id, [...(seatsOf.get(best.id) ?? []), seat.item.id])
  }
  const sets = hosts.filter((h) => seatsOf.has(h.item.id)).map((h) => ({ host: h.item.id, seats: seatsOf.get(h.item.id)! }))
  return { sets, hostOf }
}

/** Whether two items are one set's: a seat and its host, or two seats at one host. */
export function sameSeatingSet(sets: SeatingSets, a: string, b: string): boolean {
  const ha = sets.hostOf.get(a) ?? a
  const hb = sets.hostOf.get(b) ?? b
  return ha === hb && (sets.hostOf.has(a) || sets.hostOf.has(b))
}

/** A side of an item that keeps clear floor, as `itemClearanceZones` names it. */
type Side = 'front' | 'back' | 'left' | 'right'

/** The clear floor zones of an item, as `itemClearanceZones` gives them. */
type ZonesOf = (item: Item) => { side: Side; zone: Vec2[]; clearance: number }[]

/**
 * The clear floor a host keeps, moved out past its seats: on each side, the seats standing in the
 * zone it keeps there (`touches`) push the zone's start out to their outer edge; a side with no
 * seat in it keeps its own zone. A curved host keeps its own zones.
 */
export function setClearanceZones(
  host: Item,
  seats: readonly (readonly Vec2[])[],
  zonesOf: ZonesOf,
  touches: (zone: readonly Vec2[], seat: readonly Vec2[]) => boolean
): { side: Side; zone: Vec2[]; clearance: number }[] {
  const own = zonesOf(host)
  if (host.curve !== undefined || seats.length === 0) return own
  const { at, across, front } = axes(host)
  const [width, depth] = host.size
  // How far a point stands past each face of the host, in metres.
  const past: Record<Side, (p: Vec2) => number> = {
    front: (p) => (p.x - at.x) * front.x + (p.y - at.y) * front.y - depth / 2,
    back: (p) => -((p.x - at.x) * front.x + (p.y - at.y) * front.y) - depth / 2,
    right: (p) => (p.x - at.x) * across.x + (p.y - at.y) * across.y - width / 2,
    left: (p) => -((p.x - at.x) * across.x + (p.y - at.y) * across.y) - width / 2,
  }
  return own.map((entry) => {
    const inIt = seats.filter((seat) => touches(entry.zone, seat))
    const out = Math.max(0, ...inIt.flatMap((seat) => seat.map(past[entry.side])))
    if (out === 0) return entry
    const deeper = entry.side === 'front' || entry.side === 'back'
    const sign = entry.side === 'front' || entry.side === 'right' ? 1 : -1
    const dir = deeper ? front : across
    const grown: Item = {
      ...host,
      at: [host.at[0] + (dir.x * sign * out) / 2, host.at[1] + (dir.y * sign * out) / 2],
      size: deeper ? [width, depth + out] : [width + out, depth],
    }
    return zonesOf(grown).find((z) => z.side === entry.side) ?? entry
  })
}
