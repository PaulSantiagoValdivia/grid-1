/**
 * ARE-106: `grid_measure what=sightline`, the sightline through an opening worded: for each side
 * the way it runs, the rooms, openings, fixtures and furniture its middle line passes and the wall
 * it ends on, and the openings its band reaches with their overlap and the width seen straight
 * through; with another opening, where that one stands against the line. The line itself is
 * `planSightline` in the core. Nothing here judges a line: every figure is a measure.
 */
import {
  bearingOf,
  compassPoint,
  floorOf,
  isItemKind,
  itemFootprint,
  planFacing,
  planSightline,
  sightlineTo,
  tolerance,
  type FloorPlan,
  type Sightline,
  type SightSide,
  type SightTo,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type MessageKey, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { northData, northLine } from './facing'
import { roomCalled, type Survey } from './survey'
import { lengthText } from './units'

export const SIGHTLINE_RULE = english(said('sightline.rule', { least: `${tolerance('sightlineOverlap')} m` }))

export interface SightlineAnswer {
  readonly lines: readonly string[]
  readonly data: Record<string, unknown>
}

/** Why a sightline cannot be measured, for the tool to refuse with. */
export class SightlineRefused extends Error {
  override readonly name = 'SightlineRefused'
}

const settle = (value: number): number => Number(value.toPrecision(12))
const round = (value: number): number => Math.round(settle(value * 1000)) / 1000 + 0

/** A thing the middle line passes, in order along it. */
interface Passed {
  readonly kind: 'room' | 'outside' | 'opening' | 'item'
  readonly id: string | null
  readonly along: number
}

function openingSaid(plan: FloorPlan, id: string): Said {
  const type = plan.openings.find((o) => o.id === id)?.type ?? 'opening'
  return said(`sightline.opening.${type}` as MessageKey, { id: name(id) })
}

function holds(shape: readonly Vec2[], p: Vec2): boolean {
  let inside = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const a = shape[i]!
    const b = shape[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** How far along the line from `from` in `dir`, up to `reach`, it first enters a shape; null when it never does. */
function entersAt(shape: readonly Vec2[], from: Vec2, dir: Vec2, reach: number): number | null {
  if (shape.length < 3) return null
  if (holds(shape, from)) return 0
  let best: number | null = null
  for (let i = 0; i < shape.length; i += 1) {
    const a = shape[i]!
    const b = shape[(i + 1) % shape.length]!
    const e = { x: b.x - a.x, y: b.y - a.y }
    const den = dir.x * e.y - dir.y * e.x
    if (Math.abs(den) < tolerance('noLength')) continue
    const w = { x: a.x - from.x, y: a.y - from.y }
    const t = (w.x * e.y - w.y * e.x) / den
    const u = (w.x * dir.y - w.y * dir.x) / den
    if (t < 0 || t > reach || u < 0 || u > 1) continue
    if (best === null || t < best) best = t
  }
  return best
}

/** The rooms (or outside), openings and items the middle line of one side passes, in order. */
function passedOn(survey: Survey, line: Sightline, side: SightSide): Passed[] {
  const { plan } = survey
  const reach = side.end?.along ?? (side.crossings.at(-1)?.along ?? 0) + line.width
  const point = (t: number): Vec2 => ({ x: line.at.x + side.direction.x * t, y: line.at.y + side.direction.y * t })
  const rooms = survey.rooms.filter((r) => r.facts.floor === line.floor && r.facts.zoneOf === undefined && r.polygon.length >= 3)
  const breaks = [0, ...side.crossings.map((c) => c.along), ...(side.end === null ? [reach] : [])]
  const out: Passed[] = []
  for (let i = 0; i + 1 < breaks.length; i += 1) {
    const mid = point((breaks[i]! + breaks[i + 1]!) / 2)
    const room = rooms.find((r) => holds(r.polygon, mid))
    const last = out.filter((p) => p.kind === 'room' || p.kind === 'outside').at(-1)
    const here: Passed = room === undefined ? { kind: 'outside', id: null, along: breaks[i]! } : { kind: 'room', id: room.facts.id, along: breaks[i]! }
    if (last === undefined || last.kind !== here.kind || last.id !== here.id) out.push(here)
    const crossing = side.crossings[i]
    if (crossing !== undefined && crossing.opening !== null) out.push({ kind: 'opening', id: crossing.opening, along: crossing.along })
  }
  for (const item of plan.items ?? []) {
    if (floorOf(item) !== line.floor || !isItemKind(item.kind)) continue
    let shape: Vec2[]
    try {
      shape = itemFootprint(item)
    } catch {
      continue
    }
    const t = entersAt(shape, line.at, side.direction, reach)
    if (t !== null) out.push({ kind: 'item', id: item.id, along: t })
  }
  return out.sort((a, b) => a.along - b.along || (a.kind === 'opening' ? -1 : 0))
}

/** The sightline through an opening, and with `to` where another opening stands against it. */
export function sightlineAnswer(survey: Survey, from: string, to: string | null, display: Display): SightlineAnswer {
  const { plan } = survey
  const opening = plan.openings.find((o) => o.id === from)
  if (opening === undefined) throw new SightlineRefused(`There is no door, window or opening ${JSON.stringify(from)} in the plan.`)
  const line = planSightline(plan, from)
  if (line === null) throw new SightlineRefused(`Opening ${JSON.stringify(from)} has no hole Grid can measure; grid_check says why.`)
  const facing = planFacing(plan)
  const L = (v: number): string => lengthText(v, display)
  const way = (dir: Vec2): { way: string; bearing: number } => {
    const bearing = bearingOf(dir, facing.orientation, facing.northUsed) ?? 0
    return { way: compassPoint(bearing), bearing: Math.round(bearing) }
  }
  const lines = [english(said('sightline.heading', { opening: openingSaid(plan, from), width: L(line.width), wall: name(line.wall) })), northLine(facing)]
  const sides = line.sides.map((side) => {
    const passed = passedOn(survey, line, side)
    const { way: w, bearing } = way(side.direction)
    const passes = passed.map((p): Said => {
      if (p.kind === 'room') return said('sightline.pass.room', { room: name(roomCalled(survey.byId.get(p.id!)!.facts)) })
      if (p.kind === 'outside') return said('sightline.pass.outside')
      if (p.kind === 'opening') return said('sightline.pass.opening', { opening: openingSaid(plan, p.id!), along: L(p.along) })
      const item = (plan.items ?? []).find((i) => i.id === p.id)!
      return said('sightline.pass.item', { item: `${item.kind} ${JSON.stringify(item.id)}`, along: L(p.along) })
    })
    const end = side.end === null ? said('sightline.end.leaves') : said('sightline.end.wall', { wall: name(side.end.wall), along: L(side.end.along) })
    lines.push(english(said('sightline.side', { way: w, bearing: `${bearing}°`, passes: joined(passes, 'join.comma'), end })))
    const reaches = side.reaches.map((r) => said('sightline.reach', { opening: openingSaid(plan, r.opening), along: L(r.along), overlap: L(r.overlap), seen: L(r.seen), offset: L(Math.abs(r.offset)) }))
    lines.push(english(reaches.length === 0 ? said('sightline.band.none', { width: L(line.width) }) : said('sightline.band', { width: L(line.width), reaches: joined(reaches, 'join.semicolon') })))
    if (side.stops.length > 0) lines.push(english(said('sightline.stops', { stops: joined(side.stops.map((s) => said('sightline.stop', { wall: name(s.wall), along: L(s.along), width: L(s.width) })), 'join.comma', 'join.commaAnd') })))
    if (side.leaves > 0) lines.push(english(said('sightline.leaves', { width: L(side.leaves) })))
    return {
      way: w,
      bearing,
      direction: { x: round(side.direction.x), y: round(side.direction.y) },
      passes: passed.map((p) => ({ kind: p.kind, id: p.id, along: round(p.along) })),
      end: side.end === null ? null : { wall: side.end.wall, along: round(side.end.along), at: { x: round(side.end.at.x), y: round(side.end.at.y) } },
      reaches: side.reaches.map((r) => ({ opening: r.opening, wall: r.wall, along: round(r.along), offset: round(r.offset), overlap: round(r.overlap), seen: round(r.seen), onLine: r.onLine })),
      stops: side.stops.map((s) => ({ wall: s.wall, along: round(s.along), width: round(s.width) })),
      leaves: round(side.leaves),
    }
  })
  let toData: Record<string, unknown> | null = null
  if (to !== null) {
    if (to === from) throw new SightlineRefused('to names the same opening as from: name another door, window or opening.')
    if (!plan.openings.some((o) => o.id === to)) throw new SightlineRefused(`There is no door, window or opening ${JSON.stringify(to)} in the plan.`)
    const found = sightlineTo(plan, line, to)!
    lines.push(english(toSaid(plan, found, (s) => sides[s]!.way, L)))
    toData = { opening: found.opening, sameFloor: found.sameFloor, side: found.side === null ? null : sides[found.side]!.way, along: round(found.along), offset: round(found.offset), overlap: round(found.overlap), seen: round(found.seen), onLine: found.onLine, inLine: found.seen >= tolerance('sightlineOverlap') }
  }
  return {
    lines,
    data: {
      measures: 'geometry',
      ruleApplied: false,
      ...northData(facing),
      opening: line.opening,
      wall: line.wall,
      floor: line.floor,
      width: round(line.width),
      at: { x: round(line.at.x), y: round(line.at.y) },
      sides,
      to: toData,
    },
  }
}

function toSaid(plan: FloorPlan, found: SightTo, wayOf: (side: 0 | 1) => string, L: (v: number) => string): Said {
  const opening = openingSaid(plan, found.opening)
  if (!found.sameFloor) return said('sightline.to.floor', { opening })
  if (found.side === null) return said('sightline.to.wall', { opening })
  return said('sightline.to', { opening, way: wayOf(found.side), along: L(found.along), overlap: L(found.overlap), seen: L(found.seen), offset: L(Math.abs(found.offset)) })
}

/** ARE-106: whether one opening is in line with another: some of it seen straight through the first's band. Null when either is missing or has no hole. */
export function inLineOf(plan: FloorPlan, first: string, second: string): SightTo | null {
  if (first === second) return null
  const line = planSightline(plan, first)
  if (line === null) return null
  return sightlineTo(plan, line, second)
}
