/**
 * CNT-65: seat rows laid out in a room along an edge, with aisles, in one call (`grid_lay_seats`):
 * a lecture room, a concert hall's stalls, a lounge's rows of seats.
 *
 * The rows follow an edge and face it: a side of the room (`front`), straight rows parallel to
 * its outline's extreme that way; a wall (`wall`), straight rows parallel to a straight wall or
 * arcs round a curved one's centre; or a point (`centre`), arcs round it. The first row's front
 * stands `frontClear` from the edge, each row `rowSpacing` behind the last, back to back. Along a
 * row the seats are set out block by block between the aisles, centred in each block; the aisles
 * are lines across the rows (radial on an arc), evenly spaced over the room's extent along the
 * rows, so they line up row behind row. On an arc the seats stand at the angle at which their
 * front corners touch, so neighbours never stand in each other.
 *
 * A seat is kept when its footprint, grown by `sideClear`, lies inside the room and clear of the
 * floor kept in front of each door, the columns and the items already there (`edit/fill.ts`'s
 * obstacles). Each is a plain `seat` item, `<group>-<row>-<n>`, counted from the front row and
 * from the left as one sits facing the edge: drawn, counted (one seat each) and checked as every
 * other. Laying a group out again replaces it. Every default is Grid's own figure from the
 * tolerance table, said in `guessed`; a seat's size is the built-in library's `seat`.
 *
 * Pure: a survey in, a patch out.
 */
import { convexPenetration, floorOf, limit, pointInPolygon, poleOfInaccessibility, rectInsidePolygon, tolerance, wallCurve, type Vec2 } from '@ongrid/floorplan/geometry'
import { builtInItem } from '@ongrid/floorplan/library'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { quoted } from '../fs/projectFiles'
import { planSeating } from '../quantities/seats'
import type { Survey } from '../quantities/survey'
import { roomCalled } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { boxOf, doorZones, FILL_DOOR_CLEARANCE, meet, standing, type Obstacle } from './fill'
import { idHolder } from './holder'
import { EditRefused } from './refused'

export type SeatSide = 'north' | 'south' | 'east' | 'west'
export const SEAT_SIDES: readonly SeatSide[] = ['north', 'south', 'east', 'west']

/** The most seats one call lays out. */
export const SEATS_MOST = 5000
/** The most rows one call lays out. */
export const SEAT_ROWS_MOST = 500

export interface SeatRowsRequest {
  readonly room: string
  /** The items' ids are `<group>-<row>-<n>`; `<room>-seat` when left out. */
  readonly group?: string
  /** A side of the room the rows follow and face. */
  readonly front?: SeatSide
  /** A wall the rows follow and face: straight rows by a straight wall, arcs round a curved one's centre. */
  readonly wall?: string
  /** A point the rows curve round and face. */
  readonly centre?: readonly [number, number]
  /** With centre: the radius of the first row's front, in place of frontClear. */
  readonly radius?: number
  readonly seatWidth?: number
  readonly seatDepth?: number
  /** Back of one row to back of the next. */
  readonly rowSpacing?: number
  /** How many aisles are cut across the rows. */
  readonly aisles?: number
  /** The width of each aisle. */
  readonly aisle?: number
  /** The floor kept clear between the seats and the walls. */
  readonly sideClear?: number
  /** The first row's front from the edge. */
  readonly frontClear?: number
  /** At most this many rows. */
  readonly rows?: number
  /** At most this many seats. */
  readonly count?: number
  readonly label?: string
}

interface Seat {
  readonly row: number
  readonly at: Vec2
  /** Degrees counter-clockwise: its front faces the edge. */
  readonly turn: number
  readonly corners: readonly Vec2[]
}

type Lost = 'door' | 'column' | 'item' | 'shape'

const EPS = tolerance('noLength')
const n2 = (value: number): string => value.toFixed(2)
const fixed = (value: number, places = 6): number => Math.round(value * 10 ** places) / 10 ** places + 0
const deg = (radians: number): number => {
  const d = fixed((((radians * 180) / Math.PI) % 360 + 360) % 360, 4)
  return d >= 360 ? 0 : d
}
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** The outward direction of each side, north up the drawing. */
const SIDE_OUT: Readonly<Record<SeatSide, Vec2>> = { north: { x: 0, y: 1 }, south: { x: 0, y: -1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 } }

/** A seat's footprint: its middle, its turn (its front faces (-sin, cos) of it) and its size. */
function corners(at: Vec2, turn: number, w: number, d: number): Vec2[] {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x, y]) => ({ x: at.x + x! * c - y! * s, y: at.y + x! * s + y! * c }))
}

/** Whether a seat, grown by `clear` all round, lies inside the room's floor. */
function insideRoom(at: Vec2, turn: number, w: number, d: number, clear: number, polygon: readonly Vec2[], holes: readonly (readonly Vec2[])[]): boolean {
  const c = Math.cos(-turn)
  const s = Math.sin(-turn)
  const local = (p: Vec2): Vec2 => ({ x: (p.x - at.x) * c - (p.y - at.y) * s, y: (p.x - at.x) * s + (p.y - at.y) * c })
  return rectInsidePolygon({ minX: -w / 2 - clear, minY: -d / 2 - clear, maxX: w / 2 + clear, maxY: d / 2 + clear }, polygon.map(local), holes.map((hole) => hole.map(local)))
}

/**
 * How seats stand along one row: `pitch` from middle to middle, the first `end` from a block's
 * open end and `edge` from an aisle's middle line, all in the row's own measure (metres along a
 * straight row, radians round an arc).
 */
interface Spacing {
  readonly pitch: number
  readonly end: number
  readonly edge: number
}

/** The middles of the seats in one block from `a` to `b`, centred in it. */
function block(a: number, b: number, startGap: number, endGap: number, pitch: number): number[] {
  const room = b - a - startGap - endGap
  if (room < -EPS) return []
  const n = Math.floor(Math.max(0, room) / pitch + EPS) + 1
  const spare = Math.max(0, room - (n - 1) * pitch)
  return Array.from({ length: n }, (_, i) => a + startGap + spare / 2 + i * pitch)
}

/** The middles along one row: between its ends and the aisles, block by block. */
function rowMiddles(u0: number, u1: number, closed: boolean, aisles: number, s: Spacing): number[] {
  if (closed && aisles === 0) {
    const n = Math.floor((u1 - u0) / s.pitch + EPS)
    return Array.from({ length: n }, (_, i) => u0 + (i * (u1 - u0)) / n)
  }
  const cuts = closed ? Array.from({ length: aisles + 1 }, (_, j) => u0 + (j * (u1 - u0)) / aisles) : [u0, ...Array.from({ length: aisles }, (_, j) => u0 + ((j + 1) * (u1 - u0)) / (aisles + 1)), u1]
  const out: number[] = []
  for (let j = 0; j + 1 < cuts.length; j++) {
    const startGap = closed || j > 0 ? s.edge : s.end
    const endGap = closed || j + 2 < cuts.length ? s.edge : s.end
    out.push(...block(cuts[j]!, cuts[j + 1]!, startGap, endGap, s.pitch))
  }
  return out
}

/** Where the rows stand: by a straight edge or round a centre. */
type Edge =
  | { readonly kind: 'line'; readonly n: Vec2; readonly t: Vec2; readonly front: number; readonly said: string }
  | { readonly kind: 'arc'; readonly c: Vec2; readonly first: number; readonly said: string }

/** The rows' edge from the request: a side, a wall or a centre. */
function edgeOf(survey: Survey, request: SeatRowsRequest, polygon: readonly Vec2[], middle: Vec2, floor: string, frontClear: number): Edge {
  const given = [request.front, request.wall, request.centre].filter((v) => v !== undefined).length
  if (given === 0) throw new EditRefused('Give the edge the rows follow and face: front (a side of the room), wall (a wall\'s id, straight or curved) or centre (a point the rows curve round).')
  if (given > 1) throw new EditRefused('Give one edge for the rows: front, wall or centre, not more than one.')
  if (request.radius !== undefined && request.centre === undefined) throw new EditRefused('radius is the first row\'s distance from centre: give centre too, or leave radius out.')
  const along = (n: Vec2): Vec2 => ({ x: -n.y, y: n.x })
  if (request.front !== undefined) {
    const out = SIDE_OUT[request.front]
    const n = { x: -out.x, y: -out.y }
    const front = Math.min(...polygon.map((p) => p.x * n.x + p.y * n.y))
    return { kind: 'line', n, t: along(n), front: front + frontClear, said: `facing ${request.front}` }
  }
  if (request.wall !== undefined) {
    const wall = survey.plan.walls.find((w) => w.id === request.wall)
    if (wall === undefined) {
      const meant = likelyId(request.wall, survey.plan.walls.map((w) => w.id))
      throw new EditRefused(`The plan has no wall ${quoted(request.wall)}.${meant === null ? '' : ` Did you mean ${quoted(meant)}?`}`)
    }
    if (floorOf(wall) !== floor) throw new EditRefused(`Wall ${quoted(wall.id)} is on floor ${quoted(floorOf(wall))}, not the room's, ${quoted(floor)}.`)
    const half = wall.virtual === true ? 0 : wall.thickness / 2
    const curve = wallCurve(wall)
    if (curve !== null) {
      const away = Math.hypot(middle.x - curve.centre.x, middle.y - curve.centre.y)
      if (away < curve.radius) throw new EditRefused(`The room lies inside wall ${quoted(wall.id)}'s curve, so rows round its centre would face away from it: give centre, the point the rows face, in place of wall.`)
      return { kind: 'arc', c: curve.centre, first: curve.radius + half + frontClear, said: `round wall ${quoted(wall.id)}'s curve` }
    }
    const a = { x: wall.start[0], y: wall.start[1] }
    const b = { x: wall.end[0], y: wall.end[1] }
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length < EPS) throw new EditRefused(`Wall ${quoted(wall.id)} has no length to lay rows along.`)
    let n = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
    if ((middle.x - a.x) * n.x + (middle.y - a.y) * n.y < 0) n = { x: -n.x, y: -n.y }
    return { kind: 'line', n, t: along(n), front: a.x * n.x + a.y * n.y + half + frontClear, said: `facing wall ${quoted(wall.id)}` }
  }
  const c = { x: request.centre![0], y: request.centre![1] }
  return { kind: 'arc', c, first: request.radius ?? frontClear, said: `round ${n2(c.x)},${n2(c.y)}` }
}

/** The ids of an earlier layout of the group: `<group>-<row>-<n>`. */
function groupIds(survey: Survey, group: string): string[] {
  const own = new RegExp(`^${group.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+-\\d+$`)
  return (survey.plan.items ?? []).filter((item) => own.test(item.id)).map((item) => item.id)
}

/** Seat rows laid out in a room along an edge, with aisles; the group laid out again replaces its seats. */
export function laySeats(survey: Survey, request: SeatRowsRequest): Patch {
  const plan = survey.plan
  const room = survey.byId.get(request.room)
  if (room === undefined) {
    const meant = likelyId(request.room, plan.rooms.map((r) => r.id))
    throw new EditRefused(`The plan has no room ${quoted(request.room)}.${meant === null ? '' : ` Did you mean ${quoted(meant)}?`}`)
  }
  if (room.polygon.length < 3) throw new EditRefused(`Room ${quoted(request.room)} has no outline Grid can lay seats in: grid_check says why.`)
  if (room.facts.void === true) throw new EditRefused(`Room ${quoted(roomCalled(room.facts))} is a void, open to the floor below, so it has no floor for seats.`)
  const seat = builtInItem('seat')!
  const w = request.seatWidth ?? seat.size[0]
  const d = request.seatDepth ?? seat.size[1]
  const spacing = request.rowSpacing ?? limit('seatRowSpacing')
  const aisle = request.aisle ?? limit('seatAisle')
  const aisles = request.aisles ?? 0
  const sideClear = request.sideClear ?? limit('seatAisle')
  const frontClear = request.frontClear ?? limit('seatFrontClear')
  if (spacing + EPS < d) throw new EditRefused(`Rows ${n2(spacing)} m apart, back to back, are closer than a seat is deep (${n2(d)} m), so each row would stand in the one in front.`)
  const group = request.group ?? `${request.room}-seat`
  const floor = room.facts.floor
  // A point well inside the room: which side of a wall it lies, and the way it lies from a centre.
  const inside = poleOfInaccessibility(room.polygon, undefined, room.holes).point
  const edge = edgeOf(survey, request, room.polygon, inside, floor, frontClear)
  if (edge.kind === 'arc' && edge.first <= EPS) throw new EditRefused('The first row would stand on the centre itself: give radius, or front_clear, more than 0.')

  const guessed: string[] = []
  if (request.seatWidth === undefined || request.seatDepth === undefined) guessed.push(`seats ${n2(w)} × ${n2(d)} m, the library's "seat"; give seat_width and seat_depth for yours.`)
  if (request.rowSpacing === undefined) guessed.push(`rows ${n2(spacing)} m apart, back to back, Grid's own figure, not a code's; give row_spacing for yours.`)
  if (request.aisles !== undefined && request.aisles > 0 && request.aisle === undefined) guessed.push(`aisles ${n2(aisle)} m wide, Grid's own figure, not a code's; give aisle for yours.`)
  if (request.sideClear === undefined) guessed.push(`${n2(sideClear)} m kept clear between the seats and the walls, Grid's own figure, not a code's; give side_clear for yours.`)
  if (request.frontClear === undefined && request.radius === undefined) guessed.push(`the first row's front ${n2(frontClear)} m from the edge, Grid's own figure, not a code's; give front_clear for yours.`)
  if (request.aisles === undefined) guessed.push('no aisle cut across the rows; give aisles, how many, for blocks of seats.')

  const replaced = groupIds(survey, group)
  const leaving = new Set(replaced)
  const obstacles: Obstacle[] = [...doorZones(plan, floor, FILL_DOOR_CLEARANCE), ...standing(plan, floor, leaving)]
  const lost: Record<Lost, number> = { door: 0, column: 0, item: 0, shape: 0 }
  const rowsMost = Math.min(request.rows ?? SEAT_ROWS_MOST, SEAT_ROWS_MOST)
  const seatsMost = Math.min(request.count ?? SEATS_MOST, SEATS_MOST)

  // The rows' extent: along them (u) and away from the edge.
  const rows: Seat[][] = []
  let far: number
  let u0: number
  let u1: number
  let closed = false
  if (edge.kind === 'line') {
    const along = room.polygon.map((p) => p.x * edge.t.x + p.y * edge.t.y)
    // The walls' clear floor at the rows' ends first, so the blocks are centred on the floor the seats may take.
    u0 = Math.min(...along) + sideClear
    u1 = Math.max(...along) - sideClear
    far = Math.max(...room.polygon.map((p) => p.x * edge.n.x + p.y * edge.n.y))
  } else {
    const c = edge.c
    far = Math.max(...room.polygon.map((p) => Math.hypot(p.x - c.x, p.y - c.y)))
    if (pointInPolygon(c, room.polygon, room.holes) || room.holes.some((hole) => pointInPolygon(c, hole))) {
      closed = true
      u0 = -Math.PI / 2
      u1 = u0 + 2 * Math.PI
    } else {
      const m = Math.atan2(inside.y - c.y, inside.x - c.x)
      const rel = room.polygon.map((p) => {
        let a = Math.atan2(p.y - c.y, p.x - c.x) - m
        while (a <= -Math.PI) a += 2 * Math.PI
        while (a > Math.PI) a -= 2 * Math.PI
        return a
      })
      u0 = m + Math.min(...rel)
      u1 = m + Math.max(...rel)
    }
  }

  let total = 0
  for (let k = 0; k < rowsMost && total < seatsMost; k++) {
    const middle = (edge.kind === 'line' ? edge.front : edge.first) + d / 2 + k * spacing
    if (middle - d / 2 > far + EPS) break
    const row: Seat[] = []
    let places: { at: Vec2; turn: number }[]
    if (edge.kind === 'line') {
      const turn = Math.atan2(edge.n.x, -edge.n.y)
      const s: Spacing = { pitch: w, end: w / 2, edge: w / 2 + aisle / 2 }
      places = rowMiddles(u0, u1, false, aisles, s).map((u) => ({ at: { x: edge.n.x * middle + edge.t.x * u, y: edge.n.y * middle + edge.t.y * u }, turn }))
    } else {
      const inner = middle - d / 2
      const half = Math.atan2(w / 2, inner)
      const s: Spacing = { pitch: 2 * half, end: half, edge: half + Math.asin(Math.min(1, aisle / 2 / Math.hypot(inner, w / 2))) }
      places = rowMiddles(u0, u1, closed, aisles, s).map((a) => ({ at: { x: edge.c.x + middle * Math.cos(a), y: edge.c.y + middle * Math.sin(a) }, turn: Math.atan2(Math.cos(a), -Math.sin(a)) }))
    }
    for (const { at, turn } of places) {
      if (total >= seatsMost) break
      if (!insideRoom(at, turn, w, d, sideClear, room.polygon, room.holes)) {
        lost.shape++
        continue
      }
      const outline = corners(at, turn, w, d)
      const box = boxOf(outline)
      const hit = obstacles.find((o) => meet(box, o.box) && convexPenetration(outline, o.outline) > tolerance('itemOverlap'))
      if (hit !== undefined) {
        lost[hit.what]++
        continue
      }
      row.push({ row: k + 1, at, turn, corners: outline })
      total++
    }
    rows.push(row)
  }
  while (rows.length > 0 && rows[rows.length - 1]!.length === 0) rows.pop()
  if (total === 0) throw new EditRefused(`No seat fits in room ${quoted(roomCalled(room.facts))} at this set-out (${n2(w)} × ${n2(d)} m seats, ${n2(sideClear)} m clear of the walls, the first row ${edge.kind === 'arc' ? `${n2(edge.first)} m from the centre` : `${n2(frontClear)} m from the edge`}): give smaller clearances or another edge.`)

  // The items, numbered row by row from the front and from the left as one sits facing the edge.
  const records = rows.flatMap((row) =>
    row.map((s, i) => ({
      id: `${group}-${s.row}-${i + 1}`,
      kind: 'seat',
      at: [fixed(s.at.x), fixed(s.at.y)],
      size: [w, d],
      height: seat.height,
      turn: deg(s.turn),
      ...(request.label === undefined ? {} : { label: request.label }),
      ...(floor === 'ground' ? {} : { floor }),
    }))
  )
  const taken = new Set([...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.items ?? []), ...(plan.columns ?? []), ...(plan.stairs ?? [])].map((part) => part.id).filter((id) => !leaving.has(id)))
  for (const record of records) {
    if (taken.has(record.id)) throw new EditRefused(`The id ${quoted(record.id)} the group ${quoted(group)} would give is taken by ${idHolder(plan, record.id)}. Give group another name.`)
  }

  // The counts once the seats are in: the plan's count, less the group replaced, plus the new.
  const before = planSeating(survey)
  const countedRoom = room.facts.zoneOf ?? room.facts.id
  const gone = { room: 0, floor: 0, plan: 0 }
  for (const id of replaced) {
    const was = before.byItem.get(id)
    if (was === undefined) continue
    gone.plan += was.seats
    if (was.floor === floor) gone.floor += was.seats
    if (was.room === countedRoom) gone.room += was.seats
  }
  const roomSeats = (before.rooms.get(countedRoom)?.seats ?? 0) - gone.room + total
  const floorSeats = (before.floors.get(floor)?.seats ?? 0) - gone.floor + total
  const planSeats = before.plan.seats - gone.plan + total

  const perRow = rows.map((row) => row.length)
  const blocks = closed ? Math.max(1, aisles) : aisles + 1
  const where = `room ${quoted(roomCalled(room.facts))}`
  const lostWords = [
    lost.door > 0 ? `${lost.door} for the floor kept clear in front of a door` : null,
    lost.column > 0 ? `${lost.column} for a column` : null,
    lost.item > 0 ? `${lost.item} for an item already there` : null,
  ].filter((x) => x !== null)
  const said = [
    `${replaced.length === 0 ? 'Laid out' : `Laid out again (replacing ${replaced.length})`} ${plural(total, 'seat')} in ${where}, ${edge.said}: ${plural(rows.length, 'row')}, ${Math.min(...perRow.filter((n) => n > 0))} to ${Math.max(...perRow)} a row${aisles > 0 ? `, ${plural(aisles, 'aisle')} across them (${plural(blocks, 'block')} a row)` : ''}; the group is ${quoted(group)} (${records[0]!.id} to ${records[records.length - 1]!.id}).`,
    `Seats ${n2(w)} × ${n2(d)} m, rows ${n2(spacing)} m apart back to back${aisles > 0 ? `, aisles ${n2(aisle)} m wide` : ''}, the first row's front ${edge.kind === 'arc' ? `${n2(edge.first)} m from the centre` : `${n2(frontClear)} m from the edge`}, ${n2(sideClear)} m clear of the walls.`,
    ...(lostWords.length > 0 ? [`Left out: ${lostWords.join(', ')}.`] : []),
    ...(total >= seatsMost && request.count === undefined ? [`Stopped at ${SEATS_MOST} seats, the most one call lays out: lay the rest out as another group.`] : []),
    `Seats now: ${roomSeats} in ${where}, ${floorSeats} on floor ${quoted(floor)}, ${planSeats} in the plan, as grid_measure what=seats counts them.`,
  ]
  return {
    ...emptyPatch(said),
    guessed,
    addItems: records,
    ...(leaving.size === 0 ? {} : { removeItems: leaving }),
    extra: {
      seats: total,
      group,
      first: records[0]!.id,
      last: records[records.length - 1]!.id,
      rows: rows.length,
      perRow,
      blocks,
      removed: replaced.length,
      leftOut: { door: lost.door, column: lost.column, item: lost.item },
      counts: { room: { id: countedRoom, seats: roomSeats }, floor: { id: floor, seats: floorSeats }, plan: planSeats },
    },
  }
}
