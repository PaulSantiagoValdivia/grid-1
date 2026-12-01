/**
 * ARE-98: routes from many rooms to many targets in one table: every start (rooms by id, or every
 * room of a use) against every target (rooms by id, every room of a use, or the nearest way out),
 * or against its nearest target only.
 *
 * Every row is the route `grid_measure what=route` gives for its two rooms (`routeBetween`), so a
 * row never differs from the single route: its walked length, the narrowest door or opening on it,
 * what it goes via and its points on the drawing. The person's own longest walk (`atMost`) is set
 * against each row and said as theirs; no rule is applied.
 *
 * `routeArrows` gives the routes as the plan's own drawn routes (a sketch line with its arrowhead,
 * `routeHead`) and a tag of each length, for a picture drawn on a copy of the plan.
 *
 * Pure: a survey in, numbers out. The survey and the plan are never changed.
 */
import { limit, tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { outdoorIds } from '@ongrid/floorplan/geometry/outdoor'
import { joined, name, say } from '@ongrid/floorplan/messages'
import { routeHead } from '@ongrid/floorplan/rooms'
import type { Annotation, FloorPlan, SketchItem } from '@ongrid/floorplan/types/floorplan'
import { routeBetween, type Route, type RouteStep } from './measure'
import type { Survey } from './survey'

/** Where the routes start or end: rooms by id, every room of a use, or (targets only) the nearest way out. */
export type RouteEnds = { readonly rooms: readonly string[] } | { readonly use: string; readonly floor?: string } | { readonly outside: true }

export interface RouteTableRequest {
  readonly from: Exclude<RouteEnds, { readonly outside: true }>
  readonly to: RouteEnds
  /** Each start keeps only its nearest target, by walked length. To outside it is always the nearest way out. */
  readonly nearest: boolean
  /** The person's own longest walk, in metres. */
  readonly atMost?: number
}

export interface RouteRow {
  readonly from: string
  /** A room id, or `outside`. */
  readonly to: string
  /** Walked, in metres; null when no way is found or it cannot be measured. */
  readonly length: number | null
  /** The narrowest door or opening on the way, and its width. */
  readonly narrowest: { readonly via: string; readonly width: number } | null
  /** Each door, opening, open side, stair or lift on the way, in order. */
  readonly via: readonly { readonly via: string; readonly type: RouteStep['type'] }[]
  /** The floors it passes, in order, each once. */
  readonly floors: readonly string[]
  /** Its points on the drawing (`Walked.points`); empty when it is not measured. */
  readonly points: readonly Vec2[]
  /** Whether a way is found at all. */
  readonly found: boolean
  /** Against the person's own figure: null when they gave none or the row is not measured. */
  readonly withinYours: boolean | null
}

export interface RouteTable {
  readonly from: readonly string[]
  /** The targets, or `['outside']`. */
  readonly to: readonly string[]
  readonly nearest: boolean
  /** Longest walk first; the rows not measured last. */
  readonly rows: readonly RouteRow[]
  /** The starts no way reaches any target from. */
  readonly unreached: readonly string[]
  /** How many routes were walked. */
  readonly walked: number
  readonly atMost: number | null
  /** The rows over the person's figure. */
  readonly over: number
}

/** Why a table was refused: one line. */
export class RouteTableRefused extends Error {
  override readonly name = 'RouteTableRefused'
}

/** The rooms a use names, in plan order: outdoor spaces and zones only when the use is theirs. */
function roomsOfUse(survey: Survey, use: string, floor: string | undefined): string[] {
  const outdoor = outdoorIds(survey.plan)
  return survey.plan.rooms
    .filter((r) => r.use === use)
    .map((r) => r.id)
    .filter((id) => {
      const room = survey.byId.get(id)
      if (room === undefined || room.polygon.length < 3) return false
      if (floor !== undefined && room.facts.floor !== floor) return false
      return use === 'outdoor' || !outdoor.has(id)
    })
}

function endsOf(survey: Survey, ends: RouteEnds, side: 'from' | 'to'): string[] {
  if ('outside' in ends) return ['outside']
  if ('use' in ends) {
    const found = roomsOfUse(survey, ends.use, ends.floor)
    if (found.length === 0) throw new RouteTableRefused(say('en', 'route.table.noUse', { use: ends.use, floor: ends.floor === undefined ? '' : say('en', 'route.table.onFloor', { floor: name(ends.floor) }) }))
    return found
  }
  const unknown = ends.rooms.filter((id) => !survey.byId.has(id))
  if (unknown.length > 0) throw new RouteTableRefused(say('en', 'route.table.noRoom', { rooms: joined(unknown.map((id) => name(id)), 'join.comma', 'join.and') }))
  return [...new Set(ends.rooms)]
}

function rowOf(from: string, to: string, route: Route | null, atMost: number | null): RouteRow {
  if (route === null) return { from, to, length: null, narrowest: null, via: [], floors: [], points: [], found: false, withinYours: null }
  const floors = route.floors.filter((f, i) => i === 0 || f !== route.floors[i - 1])
  const length = route.length
  return {
    from,
    to,
    length,
    narrowest: route.narrowestPassage,
    via: route.steps.map((s) => ({ via: s.via, type: s.type })),
    floors,
    points: route.points,
    found: true,
    withinYours: atMost === null || length === null ? null : length <= atMost + tolerance('lengthEqual'),
  }
}

/** Longer first; rows with no length last; then by start and target. */
function byLength(a: RouteRow, b: RouteRow): number {
  if ((a.length === null) !== (b.length === null)) return a.length === null ? 1 : -1
  if (a.length !== null && b.length !== null && Math.abs(a.length - b.length) > tolerance('noLength')) return b.length - a.length
  return a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0
}

/** Shorter first, a measured route before one that is not, then by the target's id. */
function nearer(a: RouteRow, b: RouteRow): number {
  if (a.found !== b.found) return a.found ? -1 : 1
  if ((a.length === null) !== (b.length === null)) return a.length === null ? 1 : -1
  if (a.length !== null && b.length !== null && Math.abs(a.length - b.length) > tolerance('noLength')) return a.length - b.length
  return a.to < b.to ? -1 : a.to > b.to ? 1 : 0
}

/** The table: every start against every target, or its nearest one. Refused for a room or use not in the plan, or too many routes. */
export function routeTable(survey: Survey, request: RouteTableRequest): RouteTable {
  const from = endsOf(survey, request.from, 'from')
  const to = endsOf(survey, request.to, 'to')
  const pairs = from.reduce((n, f) => n + to.filter((t) => t !== f).length, 0)
  const most = limit('routeTableMost')
  if (pairs > most) throw new RouteTableRefused(say('en', 'route.table.tooMany', { count: pairs, most }))
  const atMost = request.atMost ?? null
  const rows: RouteRow[] = []
  const unreached: string[] = []
  let walked = 0
  for (const start of from) {
    const mine: RouteRow[] = []
    for (const target of to) {
      if (target === start) continue
      walked++
      mine.push(rowOf(start, target, routeBetween(survey, start, target), atMost))
    }
    if (mine.length === 0) continue
    if (mine.every((r) => !r.found)) unreached.push(start)
    if (request.nearest || 'outside' in request.to) rows.push([...mine].sort(nearer)[0]!)
    else rows.push(...mine)
  }
  rows.sort(byLength)
  return { from, to, nearest: request.nearest || 'outside' in request.to, rows, unreached, walked, atMost, over: rows.filter((r) => r.withinYours === false).length }
}

// ---------------------------------------------------------------------------------------------
// In words, as CSV, and drawn

type Length = (metres: number) => string

/** Rooms by name, at most twelve of them, joined as a list: "Room 1, Room 2 and Room 3". */
export function roomNames(survey: Survey, ids: readonly string[]): ReturnType<typeof joined> {
  return joined(ids.slice(0, 12).map((id) => name(roomName(survey, id))), 'join.comma', 'join.and')
}

const roomName = (survey: Survey, id: string): string => {
  if (id === 'outside') return say('en', 'route.table.outside')
  const name = survey.plan.rooms.find((r) => r.id === id)?.name.trim() ?? ''
  return name === '' ? id : name
}

const viaWords = (row: RouteRow): string => row.via.map((v) => `${v.type} ${v.via}`).join(', ')

/** One line for a row. */
function rowLine(survey: Survey, row: RouteRow, L: Length): string {
  const ends = { from: name(roomName(survey, row.from)), to: row.to === 'outside' ? say('en', 'route.table.outside') : name(roomName(survey, row.to)) }
  if (!row.found) return say('en', 'route.table.noWay', ends)
  const via = row.via.length === 0 ? say('en', 'route.table.noStep') : viaWords(row)
  const narrowest = row.narrowest === null ? say('en', 'route.table.noNarrowest') : say('en', 'route.table.narrowest', { via: name(row.narrowest.via), width: L(row.narrowest.width) })
  if (row.length === null) return say('en', 'route.table.notMeasured', { ...ends, via, narrowest })
  const yours = row.withinYours === null ? '' : say('en', row.withinYours ? 'route.table.within' : 'route.table.over')
  return say('en', 'route.table.row', { ...ends, length: L(row.length), via, narrowest, yours })
}

/** The table in words: a heading, a line per row (at most `max`), the starts no way reaches, and the person's figure. */
export function routeTableLines(survey: Survey, table: RouteTable, L: Length, max = Infinity): string[] {
  const names = (ids: readonly string[]): ReturnType<typeof joined> => roomNames(survey, ids)
  const to = table.to.length === 1 && table.to[0] === 'outside' ? say('en', 'route.table.nearestOut') : table.nearest ? say('en', 'route.table.nearestOf', { to: names(table.to) }) : names(table.to)
  const lines = [say('en', 'route.table.heading', { count: table.rows.length, walked: table.walked, from: names(table.from), more: table.from.length > 12 ? say('en', 'route.table.more', { count: table.from.length - 12 }) : '', to })]
  lines.push(...table.rows.slice(0, max).map((row) => `  ${rowLine(survey, row, L)}`))
  if (table.rows.length > max) lines.push(`  ${say('en', 'route.table.rowsLeft', { count: table.rows.length - max })}`)
  if (table.unreached.length > 0) lines.push(say('en', 'route.table.unreached', { rooms: names(table.unreached) }))
  if (table.atMost !== null) {
    const measured = table.rows.filter((r) => r.length !== null)
    const overRows = table.rows.filter((r) => r.withinYours === false)
    lines.push(overRows.length === 0
      ? say('en', 'route.table.yours.within', { figure: L(table.atMost), count: measured.length })
      : say('en', 'route.table.yours.over', { figure: L(table.atMost), over: overRows.length, count: measured.length, rooms: names(overRows.map((r) => r.from)) }))
  }
  const longest = table.rows.find((r) => r.length !== null)
  if (longest !== undefined && longest.length !== null) lines.push(say('en', 'route.table.longest', { from: name(roomName(survey, longest.from)), length: L(longest.length) }))
  return lines
}

/** The table's CSV columns, its lengths in `unit`. */
export function routeTableHeader(unit: string): string[] {
  return ['from id', 'from', 'to id', 'to', `length ${unit}`, 'narrowest', `narrowest ${unit}`, 'via', 'floors', 'your figure']
}

/** The table's CSV rows; `lengths` turns metres into the CSV's unit. */
export function routeTableRows(survey: Survey, table: RouteTable, lengths: (metres: readonly (number | null)[]) => (number | null)[]): (string | number | null)[][] {
  return table.rows.map((row) => {
    const [length, width] = lengths([row.length, row.narrowest?.width ?? null])
    const yours = row.withinYours === null ? null : row.withinYours ? 'within' : 'over'
    return [row.from, roomName(survey, row.from), row.to, roomName(survey, row.to), length === null ? null : Number(length.toFixed(3)), row.narrowest?.via ?? null, width === null ? null : Number(width.toFixed(3)), row.found ? viaWords(row) : null, row.floors.join(' '), yours]
  })
}

/**
 * ARE-98: the plan with each route of the table on `floor` drawn as the plan's own drawn routes
 * are, a sketch line with its arrowhead (`routeHead`), and a tag of its length at its middle. The
 * plan given is not changed. A route that leaves the floor is not drawn and is returned in `left`.
 */
export function routeArrows(plan: FloorPlan, table: RouteTable, floor: string, L: Length): { readonly plan: FloorPlan; readonly drawn: number; readonly left: readonly RouteRow[] } {
  const sketch: SketchItem[] = []
  const notes: Annotation[] = []
  const left: RouteRow[] = []
  const taken = new Set([...(plan.sketch ?? []).map((s) => s.id), ...(plan.annotations ?? []).map((a) => a.id)])
  const fresh = (stem: string): string => {
    let n = 1
    while (taken.has(`${stem}-${n}`)) n++
    taken.add(`${stem}-${n}`)
    return `${stem}-${n}`
  }
  for (const row of table.rows) {
    if (row.points.length < 2) continue
    if (row.floors.length !== 1 || row.floors[0] !== floor) {
      left.push(row)
      continue
    }
    const shaft = row.points.map((p): [number, number] => [p.x, p.y])
    const head = routeHead(shaft)
    if (head === null) continue
    const middle = middleOf(row.points)
    sketch.push({ id: fresh('walk'), kind: 'line', category: 'walk', floor, points: [...shaft, ...head.map((p): [number, number] => [p[0], p[1]])] })
    notes.push({ id: fresh('walk-length'), kind: 'tag', text: L(row.length!), at: [middle.x, middle.y], floor })
  }
  return { plan: { ...plan, sketch: [...(plan.sketch ?? []), ...sketch], annotations: [...(plan.annotations ?? []), ...notes] }, drawn: sketch.length, left }
}

/** The point halfway along a line through points. */
function middleOf(points: readonly Vec2[]): Vec2 {
  const pieces = points.slice(1).map((p, i) => Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y))
  let rest = pieces.reduce((a, b) => a + b, 0) / 2
  for (let i = 0; i < pieces.length; i++) {
    if (rest <= pieces[i]! || i === pieces.length - 1) {
      const t = pieces[i]! === 0 ? 0 : Math.min(1, rest / pieces[i]!)
      return { x: points[i]!.x + (points[i + 1]!.x - points[i]!.x) * t, y: points[i]!.y + (points[i + 1]!.y - points[i]!.y) * t }
    }
    rest -= pieces[i]!
  }
  return points[0]!
}
