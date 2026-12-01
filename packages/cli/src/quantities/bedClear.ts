/**
 * CNT-66: the clear floor round every bed, side by side: its head, its left, its right and its
 * foot, in every bay (the room or zone it stands in), on every floor, in one call.
 *
 * Each side is measured square out from the bed, over the side's whole length, to the nearest
 * thing that bounds it: a face of its room's outline (a wall's face, or the room's edge where no
 * wall stands, its holes too), a column, or another item standing on the floor. Items hung above
 * the plan's cut, rugs and points bound nothing. A zone is part of its room (CNT-8), so a bed in a
 * bay that is a zone of a ward is measured in the whole ward and listed in its bay.
 *
 * The measure is exact, not by rays: every edge of what may bound a side is cut to the strip square
 * out from it, and the nearest point of what is left is the clear floor. An edge that only touches
 * the strip at its ends (the wall behind a bed's head, met by its sides) bounds nothing.
 *
 * Each side is set against the person's own figure from the brief when it gives one for the bed's
 * room (`bed_side_clear`, `bed_foot_clear`), else the clear floor the bed keeps there itself (its
 * `clearance` at the foot and `clearSides`, from its library entry or stated on it), else nothing.
 * A side bounded by another bed is measured to that bed: the gap is for both, and the line names it.
 *
 * Pure: a survey in, plain data out. The sentences are the message files' (`bedClear.*`).
 */
import {
  bearingOf,
  compassPoint,
  dot,
  isPointKind,
  isRaised,
  itemNameSaid,
  liesUnderfoot,
  planOrientation,
  pointInPolygon,
  sub,
  tolerance,
  type CompassPoint,
  type Item,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said, type Value } from '@ongrid/floorplan/messages'
import { fixturesOf } from './use'
import { roomCalled, type Survey, type SurveyRoom } from './survey'

/** A side of a bed: its head (its back), its own left and right, and its foot (its front). */
export type BedSide = 'head' | 'left' | 'right' | 'foot'
export const BED_SIDES: readonly BedSide[] = ['head', 'left', 'right', 'foot']

/** Whose figure a side is set against. */
export type BedFigureFrom = 'person' | 'item' | 'library'

/** What bounds a side: a wall's face, the room's edge where no wall stands, a column or an item. */
export interface BedBound {
  readonly kind: 'wall' | 'edge' | 'column' | 'item'
  readonly id: string | null
}

export interface BedSideClear {
  readonly side: BedSide
  /** The way it faces, by the plan's north (the top of the drawing when it states none). */
  readonly way: CompassPoint
  /** The clear floor square out from it, in metres; null when nothing bounds it. */
  readonly clear: number | null
  readonly bound: BedBound | null
  readonly figure: number | null
  readonly from: BedFigureFrom | null
  readonly short: boolean
}

export interface BedClear {
  readonly id: string
  /** The library entry it was placed from, or null. */
  readonly library: string | null
  /** The room or zone it stands in. */
  readonly bay: string
  /** The room it is measured in: its bay's room when the bay is a zone. */
  readonly room: string
  readonly floor: string
  readonly sides: readonly BedSideClear[]
}

export interface BedClears {
  readonly beds: readonly BedClear[]
  /** The beds that stand in no room, not measured. */
  readonly noRoom: readonly string[]
  readonly northStated: boolean
}

/**
 * The person's figure for a side of a bed standing in these rooms (its bay, then its bay's room),
 * or null: `side` for its left and right, `foot` for its foot.
 */
export type BedFigures = (figure: 'side' | 'foot', rooms: readonly string[]) => number | null

export interface BedAsk {
  /** One bay or room only, by id: the beds standing in it, or in its zones. */
  readonly room?: string
}

/** A side as the strip square out from it: its first corner, the way along it, the way out and its length. */
interface Strip {
  readonly side: BedSide
  readonly origin: Vec2
  readonly along: Vec2
  readonly out: Vec2
  readonly length: number
}

/** The bed's four sides from its middle, turn and size (a bed is never curved). */
function stripsOf(item: Item): Strip[] {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const across: Vec2 = { x: Math.cos(turn), y: Math.sin(turn) }
  const front: Vec2 = { x: -Math.sin(turn), y: Math.cos(turn) }
  const [w, d] = item.size
  const at = (u: number, v: number): Vec2 => ({ x: item.at[0] + across.x * u * w + front.x * v * d, y: item.at[1] + across.y * u * w + front.y * v * d })
  const back: Vec2 = { x: -front.x, y: -front.y }
  const left: Vec2 = { x: -across.x, y: -across.y }
  return [
    { side: 'head', origin: at(-0.5, -0.5), along: across, out: back, length: w },
    { side: 'left', origin: at(-0.5, -0.5), along: front, out: left, length: d },
    { side: 'right', origin: at(0.5, -0.5), along: front, out: across, length: d },
    { side: 'foot', origin: at(-0.5, 0.5), along: across, out: front, length: w },
  ]
}

/**
 * The nearest an edge comes, square out from a side, within the strip over the side's length; null
 * when it does not reach the strip in front of the side. An edge crossing the side's own line is
 * at 0. Its ends are kept off the strip's ends by `wallContact`, so a wall the side only meets at
 * a corner bounds nothing.
 */
function edgeReach(strip: Strip, a: Vec2, b: Vec2): number | null {
  const ua = dot(sub(a, strip.origin), strip.along)
  const ub = dot(sub(b, strip.origin), strip.along)
  const va = dot(sub(a, strip.origin), strip.out)
  const vb = dot(sub(b, strip.origin), strip.out)
  const lo = tolerance('wallContact')
  const hi = strip.length - lo
  if (!(hi > lo)) return null
  // The part of the edge with lo ≤ u ≤ hi, as its two ends' v.
  let t0 = 0
  let t1 = 1
  const du = ub - ua
  if (Math.abs(du) < tolerance('noLength')) {
    if (ua < lo || ua > hi) return null
  } else {
    const s0 = (lo - ua) / du
    const s1 = (hi - ua) / du
    t0 = Math.max(t0, Math.min(s0, s1))
    t1 = Math.min(t1, Math.max(s0, s1))
    if (t0 > t1) return null
  }
  const v0 = va + (vb - va) * t0
  const v1 = va + (vb - va) * t1
  const behind = -tolerance('wallContact')
  if (v0 < behind && v1 < behind) return null
  return Math.max(0, Math.min(v0, v1))
}

const edgesOf = (ring: readonly Vec2[]): [Vec2, Vec2][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!])

/** The whole room a room is part of (CNT-8: a zone is part of its room). */
function wholeRoom(survey: Survey, id: string | null): SurveyRoom | undefined {
  if (id === null) return undefined
  const room = survey.byId.get(id)
  if (room?.facts.zoneOf !== undefined) {
    const of = survey.byId.get(room.facts.zoneOf)
    if (of !== undefined && of.polygon.length >= 3) return of
  }
  return room
}

const round = (v: number): number => Math.round(v * 1e6) / 1e6

/** Every side of every bed standing in a room, with its figure. Never throws on a plan the survey reads. */
export function bedClearances(survey: Survey, figures: BedFigures, ask: BedAsk = {}): BedClears {
  const { rows, itemById, columnById, obstacles } = fixturesOf(survey)
  const orientation = planOrientation(survey.plan)
  const north = orientation.north ?? 0
  const way = (dir: Vec2): CompassPoint => compassPoint(bearingOf(dir, orientation, north) ?? 0)
  const beds: BedClear[] = []
  const noRoom: string[] = []
  for (const row of rows) {
    if (row.kind !== 'bed') continue
    const item = itemById.get(row.id)
    if (item === undefined) continue
    const room = wholeRoom(survey, row.room)
    if (row.room === null || room === undefined || room.polygon.length < 3) {
      noRoom.push(row.id)
      continue
    }
    // Its bay: the zone of its room its middle stands in (a zone is never an item's room), else its room.
    const middle: Vec2 = { x: item.at[0], y: item.at[1] }
    const zone = survey.rooms.find((r) => r.facts.zoneOf === room.facts.id && r.polygon.length >= 3 && pointInPolygon(middle, r.polygon, r.holes))
    const bay = zone?.facts.id ?? row.room
    if (ask.room !== undefined && bay !== ask.room && row.room !== ask.room && room.facts.id !== ask.room) continue
    const rooms = [...new Set([bay, row.room, room.facts.id])]
    // What may bound a side: the room's outline and holes, and what stands on its floor.
    const bounds: { bound: BedBound; a: Vec2; b: Vec2 }[] = room.edges.map((e) => ({ bound: { kind: e.wall === null ? 'edge' : 'wall', id: e.wall?.id ?? null }, a: e.from, b: e.to }))
    for (const o of obstacles(row.floor)) {
      if (o.id === item.id) continue
      const column = columnById.has(o.id)
      const other = itemById.get(o.id)
      if (!column && (other === undefined || isRaised(other) || liesUnderfoot(other.kind) || isPointKind(other.kind))) continue
      for (const [a, b] of edgesOf(o.outline)) bounds.push({ bound: { kind: column ? 'column' : 'item', id: o.id }, a, b })
    }
    const sides = stripsOf(item).map((strip): BedSideClear => {
      let clear: number | null = null
      let bound: BedBound | null = null
      for (const edge of bounds) {
        const reach = edgeReach(strip, edge.a, edge.b)
        if (reach !== null && (clear === null || reach < clear - tolerance('joint'))) {
          clear = reach
          bound = edge.bound
        }
      }
      const { figure, from } = figureOf(item, strip.side, rooms, figures)
      return { side: strip.side, way: way(strip.out), clear: clear === null ? null : round(clear), bound, figure, from, short: figure !== null && clear !== null && clear + tolerance('joint') < figure }
    })
    beds.push({ id: item.id, library: item.library ?? null, bay, room: room.facts.id, floor: row.floor, sides })
  }
  return { beds, noRoom, northStated: orientation.north !== null }
}

/** A side's figure: the person's, else the bed's own (from its library entry or stated on it), else none. */
function figureOf(item: Item, side: BedSide, rooms: readonly string[], figures: BedFigures): { figure: number | null; from: BedFigureFrom | null } {
  if (side !== 'head') {
    const yours = figures(side === 'foot' ? 'foot' : 'side', rooms)
    if (yours !== null) return { figure: yours, from: 'person' }
  }
  const own = side === 'foot' ? item.clearance : side === 'head' ? item.clearSides?.back : item.clearSides?.[side]
  if (own === undefined || !(own > 0)) return { figure: null, from: null }
  const filled = item.fromLibrary?.includes(side === 'foot' ? 'clearance' : 'clearSides') === true
  return { figure: own, from: filled ? 'library' : 'item' }
}

type Length = (metres: number) => string

const wayOf = (point: CompassPoint): Said => said(`describe.way.${point}`)

/** What bounds a side, in words. */
export function boundSaid(survey: Survey, bound: BedBound | null): Value {
  if (bound === null) return said('bedClear.bound.none')
  if (bound.kind === 'edge') return said('bedClear.bound.edge')
  if (bound.kind === 'wall') return said('bedClear.bound.wall', { wall: name(bound.id ?? '') })
  if (bound.kind === 'column') return said('bedClear.bound.column', { column: name(bound.id ?? '') })
  const item = fixturesOf(survey).itemById.get(bound.id ?? '')
  return item === undefined ? name(bound.id ?? '') : itemNameSaid(item)
}

/** A side's line: its clear floor, what bounds it and its figure. */
function sideSaid(survey: Survey, side: BedSideClear, L: Length): Said {
  const clear = side.clear === null ? said('bedClear.open') : L(side.clear)
  const values = { side: said(`bedClear.side.${side.side}`), way: wayOf(side.way), clear, bound: boundSaid(survey, side.bound) }
  if (side.figure === null || side.from === null) return said('bedClear.side', values)
  const against = said(side.short ? `bedClear.against.${side.from}.short` : `bedClear.against.${side.from}`, { figure: L(side.figure), by: L(Math.max(0, side.figure - (side.clear ?? 0))) })
  return said('bedClear.side.figure', { ...values, against })
}

/** The table in lines, bay by bay, in English; the closing rule is the caller's. */
export function bedLines(survey: Survey, found: BedClears, L: Length): string[] {
  const shortSides = found.beds.reduce((n, bed) => n + bed.sides.filter((s) => s.short).length, 0)
  const lines: string[] = [english(said('bedClear.head', { count: found.beds.length, short: shortSides }))]
  if (!found.northStated) lines.push(english(said('bedClear.north.assumed')))
  if (found.beds.length === 0) lines.push(english(said('bedClear.none')))
  const { itemById } = fixturesOf(survey)
  let bay: string | null = null
  for (const bed of found.beds) {
    const key = `${bed.floor}\u0000${bed.bay}`
    if (key !== bay) {
      bay = key
      const room = survey.byId.get(bed.bay)
      const count = found.beds.filter((b) => b.bay === bed.bay && b.floor === bed.floor).length
      lines.push(english(said('bedClear.bay', { bay: name(room === undefined ? bed.bay : roomCalled(room.facts)), floor: name(bed.floor), count })))
    }
    const item = itemById.get(bed.id)
    const sides = joined(bed.sides.map((s) => sideSaid(survey, s, L)), 'join.semicolon')
    lines.push(`- ${english(said('bedClear.bed', { bed: item === undefined ? name(bed.id) : itemNameSaid(item), sides }))}`)
  }
  if (found.noRoom.length > 0) lines.push(english(said('bedClear.noRoom', { count: found.noRoom.length, beds: joined(found.noRoom.map((id) => name(id)), 'join.comma', 'join.and') })))
  return lines
}

/** The table as data, compact. */
export function bedData(found: BedClears): Record<string, unknown> {
  return {
    beds: found.beds.map((bed) => ({
      id: bed.id,
      library: bed.library,
      bay: bed.bay,
      room: bed.room,
      floor: bed.floor,
      sides: bed.sides.map((s) => ({ side: s.side, way: s.way, clear: s.clear, bound: s.bound, figure: s.figure, from: s.from, short: s.short })),
    })),
    short: found.beds.flatMap((bed) => bed.sides.filter((s) => s.short).map((s) => ({ bed: bed.id, side: s.side }))),
    noRoom: found.noRoom,
    northStated: found.northStated,
  }
}
