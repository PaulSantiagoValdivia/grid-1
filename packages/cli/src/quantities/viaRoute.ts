/**
 * ARE-101: a route through rooms in a set order, `grid_measure what=route` with `via`.
 *
 * Each leg, from one stop to the next, is walked as a route of its own (`routeBetween`), from the
 * middle of its room to the middle of the next stop, so the legs join where one stops and the
 * next starts and the walk is their sum. A leg that walks through a room the order puts later
 * is named: the order was not kept on that leg. Pure: a survey in, numbers and words out.
 */
import { joined, name, say, type Value } from '@ongrid/floorplan/messages'
import { routeBetween, type Route } from './measure'
import { roomCalledById, type Survey } from './survey'

export interface ViaLeg {
  /** 1 for the first leg. */
  readonly leg: number
  readonly from: string
  readonly to: string
  readonly route: Route
}

/** A room a leg walks through before its turn in the order. */
export interface OutOfOrder {
  readonly leg: number
  readonly room: string
  /** Its place in the order, 1 for the room the walk starts in. */
  readonly position: number
}

export interface ViaWalk {
  readonly legs: readonly ViaLeg[]
  /** The whole walked length, in metres; null when a leg has no length. */
  readonly length: number | null
  /** The first leg with no way between its two stops, which ends the walk there. */
  readonly noWay: { readonly leg: number; readonly from: string; readonly to: string } | null
  readonly outOfOrder: readonly OutOfOrder[]
}

/** The stops in order: where it starts, the rooms to go through, and where it ends (a room or "outside"). */
export function routeThrough(survey: Survey, from: string, via: readonly string[], to: string): ViaWalk {
  const stops = [from, ...via, to]
  const legs: ViaLeg[] = []
  const outOfOrder: OutOfOrder[] = []
  for (let i = 0; i + 1 < stops.length; i++) {
    const [a, b] = [stops[i]!, stops[i + 1]!]
    // A room gone through ends its leg in its middle, so the next leg starts where this stopped.
    const route = routeBetween(survey, a, b, true, i + 2 < stops.length ? { end: 'middle' } : {})
    if (route === null) return { legs, length: null, noWay: { leg: i + 1, from: a, to: b }, outOfOrder }
    legs.push({ leg: i + 1, from: a, to: b, route })
    for (const room of route.rooms.slice(1, -1)) {
      const position = stops.findIndex((stop, k) => k > i + 1 && stop === room)
      if (position >= 0 && !outOfOrder.some((o) => o.room === room && o.leg === i + 1)) outOfOrder.push({ leg: i + 1, room, position: position + 1 })
    }
  }
  const lengths = legs.map((l) => l.route.length)
  return { legs, length: lengths.some((l) => l === null) ? null : lengths.reduce<number>((sum, l) => sum + l!, 0), noWay: null, outOfOrder }
}

/** The answer's words, one line to a thing, and its record. */
export function viaRouteAnswer(survey: Survey, walk: ViaWalk, L: (metres: number) => string): { readonly lines: readonly string[]; readonly answer: Record<string, unknown> } {
  const called = (id: string): Value => (id === 'outside' ? 'outside' : name(roomCalledById(survey, id)))
  const stops = walk.legs.length === 0 ? [] : [walk.legs[0]!.from, ...walk.legs.map((l) => l.to)]
  const lines: string[] = []
  if (walk.noWay !== null) {
    lines.push(say('en', 'route.via.noWay', { leg: walk.noWay.leg, from: called(walk.noWay.from), to: called(walk.noWay.to) }))
  } else if (walk.length !== null) {
    lines.push(say('en', 'route.via.summary', { stops: joined(stops.map(called), 'join.comma'), count: walk.legs.length, length: L(walk.length) }))
  }
  if (walk.length === null && walk.noWay === null) lines.push(say('en', 'route.via.unmeasured'))
  for (const l of walk.legs) {
    lines.push(l.route.length === null ? say('en', 'route.via.leg.unmeasured', { leg: l.leg, from: called(l.from), to: called(l.to) }) : say('en', 'route.via.leg', { leg: l.leg, from: called(l.from), to: called(l.to), length: L(l.route.length) }))
  }
  for (const o of walk.outOfOrder) lines.push(say('en', 'route.via.outOfOrder', { leg: o.leg, room: called(o.room), position: o.position, count: stops.length || o.position }))
  if (walk.noWay === null && walk.outOfOrder.length === 0) lines.push(say('en', 'route.via.inOrder'))
  const answer = {
    found: walk.noWay === null,
    length: walk.length,
    legs: walk.legs.map((l) => ({ leg: l.leg, from: l.from, to: l.to, length: l.route.length, rooms: l.route.rooms, steps: l.route.steps })),
    ...(walk.noWay === null ? {} : { noWay: walk.noWay }),
    inOrder: walk.noWay === null && walk.outOfOrder.length === 0,
    outOfOrder: walk.outOfOrder,
  }
  return { lines, answer }
}
