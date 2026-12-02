/**
 * WRT-109: opening patterns (LVL-8, C12) written on a room's side, in rooms text and by
 * `grid_add_opening` with a count or a pitch:
 *
 *   pattern <id> in <room> <side>, [<n>] doors|windows|openings <w> x <h> [, sill <m>] [, every <m>]
 *           [, margins <m> [<m>]] [, <kind>] [, floors <floor> ...]
 *   raw pattern { ...Grid's own JSON for one, naming its wall by id... }
 *
 * `<n>` is how many, `every <m>` the pitch, centre to centre; both, or one of them, as a pattern
 * takes them. `margins` keeps that much of the side clear at its two ends, the first from its west
 * end (its south end for a side running north-south), the second from the other; one figure is
 * both. A side is a compass word, or `<side>.<k>` when more than one of the room's sides faces that
 * way, counted from the west, then the south, as an opening line counts them. `floors` names the
 * floors above it repeats on, as the pattern's `floors` does.
 *
 * The side is found on the plan as written (`roomSideStretch`): the room's outline, its side facing
 * that way, and the one wall along it; the pattern stands on that wall, its margins measured from
 * the wall's start so its openings stay on the room's stretch of it (`patternOnStretch`). One whose
 * openings cannot all be placed is refused with the check's words, as a door that does not fit is. The plan
 * keeps the pattern as C12 has it, by the wall's id, and the text keeps the room and side, so a
 * wall id worked out again is never stale. A side that is more than one wall, or none, is refused.
 *
 * `patternSideLines` writes the plan's patterns back: on a room's side where one holds the
 * pattern's openings and the line says the pattern whole, else `raw pattern`.
 *
 * Pure: words and a plan in, a pattern and its notes out.
 */
import { kindFits } from '../geometry/openingKinds'
import { OpeningPatternSchema, type FloorPlan, type OpeningPattern, type OpeningKind, type Wall } from '../types/floorplan'
import { indexPlan } from '../geometry/plan'
import { tryRoomPolygon } from '../geometry/room'
import { floorOf, planForFloor } from '../geometry/floors'
import { tolerance } from '../geometry/tolerances'
import { expandPatterns } from '../geometry/patterns'
import { english, said, type MessageKey, type Values } from '../messages/say'
import { isNumberWord, metres, numberOf, RoomsStop, type PlainNumbers } from './words'

type Pt = { readonly x: number; readonly y: number }

const S2 = Math.SQRT1_2
const COMPASS: Readonly<Record<string, Pt>> = {
  north: { x: 0, y: 1 }, south: { x: 0, y: -1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 },
  ne: { x: S2, y: S2 }, nw: { x: -S2, y: S2 }, se: { x: S2, y: -S2 }, sw: { x: -S2, y: -S2 },
}

/** The words a pattern line names its openings by, and the type each is. */
const TYPE_WORDS: Readonly<Record<string, OpeningPattern['opening']['type']>> = {
  door: 'door', doors: 'door', window: 'window', windows: 'window', opening: 'opening', openings: 'opening',
}

/** The word a pattern line starts with. */
export const PATTERN_LINE_WORD = 'pattern'

/** A note on a pattern line: a refusal or a warning, with its code and line. */
export interface PatternNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

const sayAt = (key: MessageKey, values: Values): string => english(said(key, values))
const stop = (at: number, key: MessageKey, values: Values): never => {
  throw new RoomsStop('rooms/syntax', sayAt(key, { line: at, ...values }), at)
}

/** What a pattern line says, before its side is found. */
export interface PatternWords {
  readonly id: string
  readonly room: string
  readonly side: string
  readonly type: OpeningPattern['opening']['type']
  readonly width: number
  readonly height: number
  readonly sill: number | null
  readonly count: number | null
  readonly spacing: number | null
  /** Clear at the side's west (or south) end, and at its other end. */
  readonly margins: { readonly low: number; readonly high: number } | null
  readonly kind: OpeningKind | null
  readonly floors: readonly string[]
}

const WORDS_AFTER = new Set(['sill', 'every', 'margins', 'margin', 'floors'])

/** A pattern line's words: `pattern <id> in <room> <side>, ...`. */
export function patternOfWords(t: readonly string[], at: number, plain: PlainNumbers): PatternWords {
  const form = (): never => stop(at, 'rooms.pattern.form', {})
  if (t[0] !== PATTERN_LINE_WORD || t[1] === undefined || t[2] !== 'in' || t[3] === undefined || t[4] === undefined) return form()
  const id = t[1]
  const room = t[3]
  const side = t[4]
  let i = 5
  let count: number | null = null
  if (isNumberWord(t[i] ?? '') && TYPE_WORDS[t[i + 1] ?? ''] !== undefined) {
    count = Number(t[i])
    if (!Number.isInteger(count) || count < 1) stop(at, 'rooms.pattern.count', { id, count: t[i]! })
    i++
  }
  const type = TYPE_WORDS[t[i] ?? '']
  if (type === undefined || t[i + 2] !== 'x' || t[i + 1] === undefined || t[i + 3] === undefined) return form()
  const width = numberOf(t[i + 1]!, at, plain)
  const height = numberOf(t[i + 3]!, at, plain)
  i += 4
  let sill: number | null = null
  let spacing: number | null = null
  let margins: { low: number; high: number } | null = null
  let kind: OpeningKind | null = null
  const floors: string[] = []
  while (i < t.length) {
    const w = t[i]!
    if (w === 'sill' && t[i + 1] !== undefined) {
      sill = numberOf(t[i + 1]!, at, plain)
      i += 2
    } else if (w === 'every' && t[i + 1] !== undefined) {
      spacing = numberOf(t[i + 1]!, at, plain)
      i += 2
    } else if ((w === 'margins' || w === 'margin') && t[i + 1] !== undefined) {
      const low = numberOf(t[i + 1]!, at, plain)
      const two = t[i + 2] !== undefined && isNumberWord(t[i + 2]!)
      margins = { low, high: two ? numberOf(t[i + 2]!, at, plain) : low }
      i += two ? 3 : 2
    } else if (w === 'floors') {
      i++
      while (i < t.length && !WORDS_AFTER.has(t[i]!) && !kindFits(type, t[i]!)) floors.push(t[i++]!)
      if (floors.length === 0) form()
    } else if (kindFits(type, w)) {
      if (kind !== null) stop(at, 'rooms.pattern.twoKinds', { id, first: kind, second: w })
      kind = w as OpeningKind
      i++
    } else return stop(at, 'rooms.pattern.word', { id, word: w })
  }
  return { id, room, side, type, width, height, sill, count, spacing, margins, kind, floors }
}

/** A wall of a room's side and the stretch of it, from the wall's start, the side lies along. */
export interface SideStretch {
  readonly wall: Wall
  readonly lo: number
  readonly hi: number
}

/** Why a side holds no pattern: the message key and its values. */
export interface SideRefusal {
  readonly key: MessageKey
  readonly values: Values
}

interface Side {
  readonly from: Pt
  readonly to: Pt
  readonly normal: Pt
}

/** A room's inside outline as its sides, counter-clockwise, each with its outward normal; null when it cannot be drawn. */
function sidesOf(plan: FloorPlan, roomId: string): { sides: Side[]; storey: FloorPlan } | null {
  const room = plan.rooms.find((r) => r.id === roomId)
  if (room === undefined) return null
  const storey = planForFloor(plan, floorOf(room))
  const polygon = tryRoomPolygon(room, indexPlan(storey))
  if (polygon === null || polygon.length < 3) return null
  let area = 0
  for (let k = 0; k < polygon.length; k++) {
    const a = polygon[k]!
    const b = polygon[(k + 1) % polygon.length]!
    area += a.x * b.y - b.x * a.y
  }
  const ring = area >= 0 ? polygon : [...polygon].reverse()
  const sides: Side[] = []
  for (let k = 0; k < ring.length; k++) {
    const from = ring[k]!
    const to = ring[(k + 1) % ring.length]!
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (!(length > tolerance('noLength'))) continue
    sides.push({ from, to, normal: { x: (to.y - from.y) / length, y: -(to.x - from.x) / length } })
  }
  return { sides, storey }
}

const facingOf = (sides: readonly Side[], word: string): Side[] =>
  sides
    .filter((s) => s.normal.x * COMPASS[word]!.x + s.normal.y * COMPASS[word]!.y > 0.9)
    .sort((a, b) => a.from.x + a.to.x - (b.from.x + b.to.x) || a.from.y + a.to.y - (b.from.y + b.to.y))

/** The straight, solid walls a side lies along (on a face of each), with the stretch of each it covers. */
function wallsAlong(storey: FloorPlan, side: Side): SideStretch[] {
  const out: SideStretch[] = []
  const slack = tolerance('gap')
  for (const wall of storey.walls) {
    if (wall.virtual === true || wall.arc !== undefined) continue
    const dx = wall.end[0] - wall.start[0]
    const dy = wall.end[1] - wall.start[1]
    const length = Math.hypot(dx, dy)
    if (!(length > tolerance('noLength'))) continue
    const d = { x: dx / length, y: dy / length }
    if (Math.abs(d.x * side.normal.x + d.y * side.normal.y) > tolerance('parallel')) continue
    const off = (p: Pt): number => Math.abs(-(p.x - wall.start[0]) * d.y + (p.y - wall.start[1]) * d.x)
    if (Math.abs(off(side.from) - wall.thickness / 2) > slack || Math.abs(off(side.to) - wall.thickness / 2) > slack) continue
    const along = (p: Pt): number => (p.x - wall.start[0]) * d.x + (p.y - wall.start[1]) * d.y
    const lo = Math.max(0, Math.min(along(side.from), along(side.to)))
    const hi = Math.min(length, Math.max(along(side.from), along(side.to)))
    if (hi - lo > tolerance('noLength')) out.push({ wall, lo, hi })
  }
  return out
}

/** The one wall along a room's side and the stretch of it the side covers, or why there is none. */
export function roomSideStretch(plan: FloorPlan, roomId: string, sideWord: string): SideStretch | SideRefusal {
  const [word, nth] = sideWord.split('.', 2) as [string, string | undefined]
  if (!Object.hasOwn(COMPASS, word)) return { key: 'rooms.pattern.sideWord', values: { side: sideWord } }
  const drawn = sidesOf(plan, roomId)
  if (drawn === null) return { key: 'rooms.pattern.noRoom', values: { room: roomId } }
  const hits = facingOf(drawn.sides, word)
  const k = nth === undefined ? (hits.length === 1 ? 0 : -1) : Number(nth) - 1
  const side = hits[k]
  if (side === undefined) return { key: hits.length === 0 ? 'rooms.pattern.noSide' : 'rooms.pattern.whichSide', values: { room: roomId, side: sideWord, count: hits.length } }
  const walls = wallsAlong(drawn.storey, side)
  if (walls.length === 0) return { key: 'rooms.pattern.noWall', values: { room: roomId, side: sideWord } }
  if (walls.length > 1) return { key: 'rooms.pattern.walls', values: { room: roomId, side: sideWord, count: walls.length, walls: walls.map((w) => `'${w.wall.id}'`).join(', ') } }
  return walls[0]!
}

/** Whether a wall's start is the west end of a side running east-west, or its south end of one running north-south. */
function startsLow(wall: Wall): boolean {
  const dx = wall.end[0] - wall.start[0]
  const dy = wall.end[1] - wall.start[1]
  return Math.abs(dx) > tolerance('noLength') ? dx > 0 : dy > 0
}

const exact = (metresValue: number): number => Number(metresValue.toFixed(6)) + 0

/** What a pattern repeats along a stretch: its id, its opening and how many or how far apart. */
export interface StretchPattern {
  readonly id: string
  readonly opening: OpeningPattern['opening']
  readonly count?: number
  readonly spacing?: number
  readonly margins?: { readonly low: number; readonly high: number }
  readonly floors?: readonly string[]
}

/** A pattern on a stretch of a wall: its margins measured from the wall's start and end, so its openings stay on the stretch. */
export function patternOnStretch(stretch: SideStretch, pattern: StretchPattern): OpeningPattern {
  const length = Math.hypot(stretch.wall.end[0] - stretch.wall.start[0], stretch.wall.end[1] - stretch.wall.start[1])
  const low = pattern.margins?.low ?? 0
  const high = pattern.margins?.high ?? 0
  const [atStart, atEnd] = startsLow(stretch.wall) ? [low, high] : [high, low]
  return {
    id: pattern.id,
    wall: stretch.wall.id,
    opening: pattern.opening,
    ...(pattern.count === undefined ? {} : { count: pattern.count }),
    ...(pattern.spacing === undefined ? {} : { spacing: pattern.spacing }),
    margins: { start: exact(stretch.lo + atStart), end: exact(length - stretch.hi + atEnd) },
    ...(pattern.floors === undefined || pattern.floors.length === 0 ? {} : { floors: [...pattern.floors] }),
  }
}

/** The pattern's openings the plan places, by id, or the first problem placing them gives. */
function placedOf(plan: FloorPlan, pattern: OpeningPattern): { count: number; problem: string | null } {
  const trial = expandPatterns({ ...plan, patterns: [...(plan.patterns ?? []).filter((p) => p.id !== pattern.id), pattern] })
  const problem = trial.issues.find((issue) => issue.id === pattern.id)
  return { count: trial.placed.get(pattern.id)?.length ?? 0, problem: problem === undefined ? null : problem.message }
}

/** WRT-109: a pattern's openings the plan would place, and what keeps one from being placed: for an answer. */
export function patternPlaced(plan: FloorPlan, pattern: OpeningPattern): { count: number; problem: string | null } {
  return placedOf(plan, pattern)
}

/** `raw pattern {...}`: Grid's own JSON for a pattern. */
export function rawPatternOf(json: string, at: number): OpeningPattern {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return stop(at, 'rooms.pattern.rawJson', {})
  }
  const read = OpeningPatternSchema.safeParse(value)
  if (read.success) return read.data
  const issue = read.error.issues[0]!
  return stop(at, 'rooms.pattern.raw', { why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` })
}

/** The pattern lines of a text, kept with their floor until the plan is written. */
export class PatternLines {
  private readonly entries: Array<{ readonly line: number; readonly words?: PatternWords; readonly raw?: OpeningPattern; readonly floor: string | null }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  /** One `pattern` line; `floor` the block it is under. */
  read(t: readonly string[], at: number, plain: PlainNumbers, floor: string | null): void {
    this.entries.push({ line: at, words: patternOfWords(t, at, plain), floor })
  }

  /** `raw pattern {...}`. */
  raw(json: string, at: number): void {
    this.entries.push({ line: at, raw: rawPatternOf(json, at), floor: null })
  }

  /**
   * The plan's patterns, in the order of their lines. `plan` is the plan as written, null when it
   * cannot be read (the lines are then left to what else is wrong with it); `roomId` gives a room
   * written on a floor its plan id; `windowSill` is the text's window sill.
   */
  finish(plan: FloorPlan | null, roomId: (floor: string | null, room: string) => string, windowSill: number): { patterns?: OpeningPattern[]; problems: PatternNote[]; warnings: PatternNote[]; guesses: string[] } {
    const problems: PatternNote[] = []
    const warnings: PatternNote[] = []
    const guesses: string[] = []
    if (this.entries.length === 0 || plan === null) return { problems, warnings, guesses }
    const patterns: OpeningPattern[] = []
    const seen = new Set<string>()
    for (const entry of this.entries) {
      const id = entry.raw?.id ?? entry.words!.id
      if (seen.has(id)) {
        problems.push({ code: 'rooms/duplicate-id', line: entry.line, message: sayAt('rooms.pattern.twice', { line: entry.line, id }) })
        continue
      }
      seen.add(id)
      if (entry.raw !== undefined) {
        patterns.push(entry.raw)
        continue
      }
      const words = entry.words!
      const room = roomId(entry.floor, words.room)
      if (!plan.rooms.some((r) => r.id === room)) {
        problems.push({ code: 'rooms/unknown-room', line: entry.line, message: sayAt('rooms.pattern.unknownRoom', { line: entry.line, id, room: words.room }) })
        continue
      }
      const found = roomSideStretch(plan, room, words.side)
      if ('key' in found) {
        problems.push({ code: 'rooms/no-side', line: entry.line, message: sayAt('rooms.pattern.side', { line: entry.line, id, why: said(found.key, found.values) }) })
        continue
      }
      const opening: OpeningPattern['opening'] = {
        type: words.type,
        width: words.width,
        height: words.height,
        sill: words.sill ?? (words.type === 'window' ? windowSill : 0),
        ...(words.kind === null ? {} : { kind: words.kind }),
      }
      if (words.count === null && words.spacing === null) {
        problems.push({ code: 'rooms/syntax', line: entry.line, message: sayAt('rooms.pattern.howMany', { line: entry.line, id }) })
        continue
      }
      const pattern = patternOnStretch(found, {
        id,
        opening,
        ...(words.count === null ? {} : { count: words.count }),
        ...(words.spacing === null ? {} : { spacing: words.spacing }),
        ...(words.margins === null ? {} : { margins: words.margins }),
        floors: words.floors,
      })
      patterns.push(pattern)
      // One that cannot be placed whole is refused by the check of the plan written (`pattern/…`).
      const placed = placedOf({ ...plan, patterns }, pattern)
      if (placed.problem === null) guesses.push(sayAt('rooms.pattern.placed', { line: entry.line, id, count: placed.count, type: words.type, wall: found.wall.id, from: metres(pattern.margins!.start!), to: metres(Math.hypot(found.wall.end[0] - found.wall.start[0], found.wall.end[1] - found.wall.start[1]) - pattern.margins!.end!) }))
    }
    return { patterns, problems, warnings, guesses }
  }
}

/** A pattern back on a room's side: the room, the side word and the margins at its low and high ends; null when no room's side holds it. */
function sideOfPattern(plan: FloorPlan, pattern: OpeningPattern): { room: string; side: string; low: number; high: number } | null {
  const wall = plan.walls.find((w) => w.id === pattern.wall)
  if (wall === undefined || wall.virtual === true || wall.arc !== undefined) return null
  const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
  const start = pattern.margins?.start ?? 0
  const end = pattern.margins?.end ?? 0
  const slack = tolerance('noLength')
  for (const room of plan.rooms) {
    if (floorOf(room) !== floorOf(wall) || !(room.boundary ?? []).includes(wall.id)) continue
    const drawn = sidesOf(plan, room.id)
    if (drawn === null) continue
    for (const side of drawn.sides) {
      const along = wallsAlong(drawn.storey, side)
      if (along.length !== 1 || along[0]!.wall.id !== wall.id) continue
      const { lo, hi } = along[0]!
      if (start < lo - slack || length - end > hi + slack) continue
      const word = Object.keys(COMPASS).find((w) => side.normal.x * COMPASS[w]!.x + side.normal.y * COMPASS[w]!.y > 0.9)
      if (word === undefined) continue
      const hits = facingOf(drawn.sides, word)
      const sideWord = hits.length > 1 ? `${word}.${hits.indexOf(side) + 1}` : word
      const [atStart, atEnd] = [start - lo, end - (length - hi)]
      const [low, high] = startsLow(wall) ? [atStart, atEnd] : [atEnd, atStart]
      return { room: room.id, side: sideWord, low: exact(low), high: exact(high) }
    }
  }
  return null
}

/** A pattern's line: on a room's side when one holds it and the line says it whole, else `raw pattern`. */
export function patternSideLine(plan: FloorPlan, pattern: OpeningPattern, local: (id: string) => string = (id) => id, windowSill?: number): string {
  const raw = `raw pattern ${JSON.stringify(pattern)}`
  const { opening } = pattern
  const said = opening.hinge === undefined && opening.swing === undefined && opening.opens === undefined && opening.doorType === undefined && opening.windowType === undefined
  const side = said ? sideOfPattern(plan, pattern) : null
  if (side === null) return raw
  const words = [`pattern ${pattern.id} in ${local(side.room)} ${side.side}`, `${pattern.count === undefined ? '' : `${pattern.count} `}${opening.type}s ${metres(opening.width)} x ${metres(opening.height)}`]
  const sill = opening.sill ?? 0
  if (opening.type === 'window' ? windowSill === undefined || Math.abs(sill - windowSill) > tolerance('noLength') : sill !== 0) words.push(`sill ${metres(sill)}`)
  if (pattern.spacing !== undefined) words.push(`every ${metres(pattern.spacing)}`)
  if (side.low !== 0 || side.high !== 0) words.push(side.low === side.high ? `margins ${metres(side.low)}` : `margins ${metres(side.low)} ${metres(side.high)}`)
  if (opening.kind !== undefined) words.push(opening.kind)
  if (pattern.floors !== undefined && pattern.floors.length > 0) words.push(`floors ${pattern.floors.join(' ')}`)
  return words.join(', ')
}

/** Every pattern of the plan as its line, in the plan's order. */
export function patternSideLines(plan: FloorPlan, local?: (id: string) => string, windowSill?: number): string[] {
  return (plan.patterns ?? []).map((pattern) => patternSideLine(plan, pattern, local, windowSill))
}
