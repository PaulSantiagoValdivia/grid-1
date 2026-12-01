/**
 * ARE-99: the rooms of a plan and the ways between them in one record (`grid_measure
 * what=graph`), for an agent that builds its own map instead of asking room by room: each room
 * with its floor, use and middle; each door, doorless opening and open side with the rooms it
 * joins (or the outside), its width, sill and any step; each stair and lift between floors.
 * The ways are the way-out check's (`wayGraph`), the steps `planSteps`'. Pure.
 */
import { planFloors, planForFloor, planSteps, pointInPolygon, poleOfInaccessibility, type Vec2 } from '@ongrid/floorplan/geometry'
import { OUTSIDE, stairJoins, wayGraph } from './measure'
import type { Survey } from './survey'
import { fixturesOf } from './use'

export interface WayMapRoom {
  readonly id: string
  readonly name: string
  readonly use: string | null
  readonly floor: string
  /** The centre of the widest circle its floor holds clear of its fixtures. */
  readonly middle: Vec2
}

export interface WayMapDoorway {
  readonly via: string
  readonly type: 'door' | 'window' | 'opening' | 'open side'
  readonly floor: string
  /** The two rooms it joins, or a room and `outside`. */
  readonly rooms: readonly [string, string]
  /** The hole's width; null for an open side. */
  readonly width: number | null
  readonly sill: number
  /** A change of floor level across it: the higher room and by how much. */
  readonly step: { readonly upper: string; readonly rise: number } | null
  /** The fixtures standing in it so no one gets through; empty when it is clear. */
  readonly blockedBy: readonly string[]
}

export interface WayMap {
  readonly floors: readonly { readonly id: string; readonly name: string }[]
  readonly rooms: readonly WayMapRoom[]
  readonly doorways: readonly WayMapDoorway[]
  readonly joins: readonly { readonly kind: string; readonly via: string; readonly lower: { readonly floor: string; readonly room: string }; readonly upper: { readonly floor: string; readonly room: string } }[]
}

/** The map of one floor, or of every floor when none is given. */
export function wayMap(survey: Survey, floor?: string): WayMap {
  const floors = planFloors(survey.plan).filter((f) => floor === undefined || f.id === floor)
  const rooms: WayMapRoom[] = []
  const doorways: WayMapDoorway[] = []
  for (const f of floors) {
    const obstacles = fixturesOf(survey).obstacles(f.id)
    for (const r of survey.rooms) {
      if (r.facts.floor !== f.id || r.polygon.length < 3 || r.facts.zoneOf !== undefined) continue
      // Its middle clear of the fixtures standing in it, so a robot sent there can stand there.
      const inRoom = obstacles.filter((o) => o.outline.some((p) => pointInPolygon(p, r.polygon, r.holes)))
      rooms.push({ id: r.facts.id, name: r.facts.name, use: r.facts.use ?? null, floor: f.id, middle: poleOfInaccessibility(r.polygon, undefined, [...r.holes, ...inRoom.map((o) => o.outline)]).point })
    }
    const graph = wayGraph(survey, f.id)
    const steps = planSteps(planForFloor(survey.plan, f.id))
    const seen = new Set<string>()
    const add = (via: string, a: string, b: string, blockedBy: readonly string[]): void => {
      const key = b === OUTSIDE ? `${via}\u0000${a}` : via
      if (seen.has(key)) return
      seen.add(key)
      const opening = survey.facts.openings.get(via)
      const other = b === OUTSIDE ? 'outside' : b
      const s = steps.find((x) => (x.openingId ?? x.wallId) === via && [x.upper, x.lower].includes(a))
      doorways.push({
        via,
        type: opening?.type ?? 'open side',
        floor: f.id,
        rooms: [a, other],
        width: opening?.width ?? null,
        sill: opening?.sill ?? 0,
        step: s === undefined ? null : { upper: s.upper, rise: s.rise },
        blockedBy,
      })
    }
    for (const [room, ways] of graph.next) for (const w of ways) add(w.via, room, w.room, [])
    for (const b of graph.blocked) if (b.rooms[0] !== undefined) add(b.opening, b.rooms[0], b.rooms[1] ?? OUTSIDE, b.by)
    for (const c of graph.common) add(c.via, c.room, 'common parts', [])
  }
  const ids = new Set(floors.map((f) => f.id))
  const joins = stairJoins(survey.plan, true).joins.filter((j) => ids.has(j.lower.floor) || ids.has(j.upper.floor)).map((j) => ({ kind: j.kind, via: j.via, lower: j.lower, upper: j.upper }))
  return { floors: floors.map((f) => ({ id: f.id, name: f.name || f.id })), rooms, doorways, joins }
}
