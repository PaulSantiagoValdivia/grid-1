/**
 * WRT-103: a row of rooms checked against its overall, as a sketch's chain of sizes is checked
 * against the length taped across it:
 *
 *   overall <room> <room> ... <east-west|north-south> <length> [inside|outside] [within <m>]
 *
 * The rooms are written in the order they stand in the row, from either end. The row is measured
 * on the plan as drawn: from the first room's inside face to the last one's (`inside`, the
 * default), or to the outside faces of the walls beyond them (`outside`), each room's extent and
 * every wall between two of them in turn. When the row is further from the overall than `within`
 * (the taped tolerance when not written), the text is refused with the whole chain written out,
 * so the figure that is wrong can be found; when it adds up, the answer says so.
 *
 * Nothing is drawn, placed or kept in the plan from the line: it checks the text.
 *
 * Pure: words in, the problems and the guesses out.
 */
import { indexPlan, type PlanIndex } from '../geometry/plan'
import { tryRoomPolygon } from '../geometry/room'
import { tolerance } from '../geometry/tolerances'
import { wallFaces } from '../geometry/wall'
import { floorOf } from '../geometry/floors'
import { english, said, type Said, type Values } from '../messages/say'
import type { MessageKey } from '../messages/en'
import type { FloorPlan, Room } from '../types/floorplan'
import { metres, numberOf, RoomsStop, type PlainNumbers } from './words'

/** The first word of the lines this file reads. */
export const OVERALL_LINE_WORDS: readonly string[] = ['overall']

const WAYS = ['east-west', 'north-south'] as const
type Way = (typeof WAYS)[number]

/** What one overall line says. */
interface OverallWords {
  readonly line: number
  readonly rooms: readonly string[]
  readonly way: Way
  readonly length: number
  readonly outside: boolean
  readonly within?: number
  /** The floor block the line is under, which a room's id is looked for on first. */
  readonly floor: string | null
}

/** A note on the lines, as the compiler records its others. */
interface OverallNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

class OverallRefused extends Error {
  override readonly name = 'OverallRefused'
  constructor(readonly sentence: Said) {
    super(english(sentence))
  }
}

const refuse = (key: MessageKey, values?: Values): never => {
  throw new OverallRefused(said(key, values))
}
const atLine = (at: number, sentence: Said): Said => said('rooms.overall.atLine', { line: at, said: sentence })
const usage = (at: number): never => {
  throw new RoomsStop('rooms/overall', english(atLine(at, said('rooms.overall.usage'))), at)
}

/** One line's words, `overall` first. Refused with its line (`rooms/overall`). */
function overallOfWords(t: readonly string[], at: number, plain: PlainNumbers, floor: string | null): OverallWords {
  const k = t.findIndex((w) => (WAYS as readonly string[]).includes(w))
  if (k < 2 || t[k + 1] === undefined) usage(at)
  const rooms = t.slice(1, k)
  const length = numberOf(t[k + 1]!, at, plain)
  if (!(length > 0)) usage(at)
  let outside: boolean | null = null
  let within: number | undefined
  for (let i = k + 2; i < t.length; i++) {
    const w = t[i]!
    if ((w === 'inside' || w === 'outside') && outside === null) outside = w === 'outside'
    else if (w === 'within' && within === undefined && t[i + 1] !== undefined) {
      within = numberOf(t[++i]!, at, plain)
      if (!(within >= 0)) usage(at)
    } else usage(at)
  }
  return { line: at, rooms, way: t[k] as Way, length, outside: outside === true, ...(within === undefined ? {} : { within }), floor }
}

/** The room a word names: on the line's floor first, as a taped line finds it. */
function roomNamed(word: string, plan: FloorPlan, floor: string | null): Room {
  const byId = (id: string): Room | undefined => plan.rooms.find((r) => r.id === id)
  const own = byId(word)
  if (floor !== null && (own === undefined || floorOf(own) !== floor)) {
    const onFloor = byId(`${floor}-${word}`)
    if (onFloor !== undefined) return onFloor
  }
  if (own !== undefined) return own
  const ids = plan.rooms.map((r) => r.id)
  return refuse('rooms.overall.noRoom', { room: word, rooms: `${ids.slice(0, 20).join(', ')}${ids.length > 20 ? ` (+${ids.length - 20})` : ''}` })
}

/** A room's extent along the row and across it, by its inside faces. */
interface Extent {
  readonly room: Room
  readonly from: number
  readonly to: number
  readonly acrossFrom: number
  readonly acrossTo: number
}

function extentOf(room: Room, index: PlanIndex, way: Way): Extent {
  const outline = tryRoomPolygon(room, index)
  if (outline === null) return refuse('rooms.overall.notDrawn', { room: room.id })
  const along = outline.map((p) => (way === 'east-west' ? p.x : p.y))
  const across = outline.map((p) => (way === 'east-west' ? p.y : p.x))
  return { room, from: Math.min(...along), to: Math.max(...along), acrossFrom: Math.min(...across), acrossTo: Math.max(...across) }
}

/**
 * The thickness of the wall beyond a room's face at `face` along the row, on the side `out`
 * (-1 toward the row's start, +1 toward its end): the straight walls of its boundary across the
 * row whose inner face lies on that face, the thickest of them.
 */
function wallBeyond(room: Room, index: PlanIndex, way: Way, face: number, out: -1 | 1): number | null {
  const near = tolerance('chainPoint')
  const along = (v: { readonly x: number; readonly y: number }): number => (way === 'east-west' ? v.x : v.y)
  let thickest: number | null = null
  for (const id of room.boundary) {
    const wall = index.wallsById.get(id)
    if (wall === undefined || wall.arc !== undefined || wall.virtual === true) continue
    const faces = wallFaces(wall)
    // Across the row: the wall runs at right angles to it.
    if (Math.abs(along(faces.left.dir)) > tolerance('noTurn')) continue
    const at = [along(faces.left.point), along(faces.right.point)].sort((a, b) => a - b)
    const inner = out < 0 ? at[1]! : at[0]!
    if (Math.abs(inner - face) > near) continue
    const t = at[1]! - at[0]!
    if (thickest === null || t > thickest) thickest = t
  }
  return thickest
}

/** One line checked against the plan as drawn: the sentence it adds up with, or refused. */
function checkRow(words: OverallWords, plan: FloorPlan, index: PlanIndex): Said {
  const near = tolerance('chainPoint')
  const rows = words.rooms.map((w) => extentOf(roomNamed(w, plan, words.floor), index, words.way))
  // The row's way: from its first room toward its second.
  const forward = rows.length < 2 || rows[1]!.from + rows[1]!.to >= rows[0]!.from + rows[0]!.to
  const ordered = forward ? rows : [...rows].reverse()
  const named = new Set(rows.map((r) => r.room.id))
  // Between two rooms of the row along it, and across from both.
  const standsBetween = (room: Room, a: Extent, b: Extent): boolean => {
    const outline = tryRoomPolygon(room, index)
    if (outline === null) return false
    const e = extentOf(room, index, words.way)
    const across = Math.min(e.acrossTo, a.acrossTo, b.acrossTo) - Math.max(e.acrossFrom, a.acrossFrom, b.acrossFrom)
    return e.from >= a.to - near && e.to <= b.from + near && across > near
  }
  const pieces: Said[] = []
  let sum = 0
  const outsideWall = (room: Room, face: number, out: -1 | 1, side: string): void => {
    const t = wallBeyond(room, index, words.way, face, out)
    if (t === null) refuse('rooms.overall.noEndWall', { room: room.id, side })
    pieces.push(said('rooms.overall.piece.outsideWall', { size: metres(t!) }))
    sum += t!
  }
  const [low, high] = words.way === 'east-west' ? ['west', 'east'] : ['south', 'north']
  if (words.outside) outsideWall(ordered[0]!.room, ordered[0]!.from, -1, low)
  for (const [k, row] of ordered.entries()) {
    const before = ordered[k - 1]
    if (before !== undefined) {
      const gap = row.from - before.to
      const beside = Math.min(row.acrossTo, before.acrossTo) - Math.max(row.acrossFrom, before.acrossFrom)
      if (gap < -near || beside <= near) refuse('rooms.overall.notInRow', { a: before.room.id, b: row.room.id, way: words.way })
      // A room standing between the two is part of the row: it is named, never taken for a wall.
      const inBetween = gap > near ? plan.rooms.find((r) => !named.has(r.id) && floorOf(r) === floorOf(row.room) && standsBetween(r, before, row)) : undefined
      if (inBetween !== undefined) refuse('rooms.overall.between', { room: inBetween.id, a: before.room.id, b: row.room.id })
      if (gap > near) {
        pieces.push(said('rooms.overall.piece.wall', { size: metres(gap) }))
        sum += gap
      }
    }
    pieces.push(said('rooms.overall.piece.room', { room: row.room.id, size: metres(row.to - row.from) }))
    sum += row.to - row.from
  }
  const last = ordered[ordered.length - 1]!
  if (words.outside) outsideWall(last.room, last.to, 1, high)
  // In the order the line writes the rooms.
  const chain = (forward ? pieces : [...pieces].reverse()).map((p) => english(p)).join(' + ')
  const rooms = words.rooms.join(', ')
  const measure = said(words.outside ? 'rooms.overall.outside' : 'rooms.overall.inside')
  const off = sum - words.length
  const within = words.within ?? tolerance('tapedAgree')
  if (Math.abs(off) > within) {
    refuse('rooms.overall.differs', { rooms, way: words.way, sum: metres(sum), measure, chain, overall: metres(words.length), off: metres(Math.abs(off)), side: said(off > 0 ? 'rooms.overall.more' : 'rooms.overall.less'), within: metres(within) })
  }
  return said('rooms.overall.agrees', { line: words.line, rooms, way: words.way, sum: metres(sum), measure, chain })
}

/** The overall lines of one rooms text, read as they come and checked once its rooms are drawn (`finish`). */
export class OverallLines {
  private readonly entries: OverallWords[] = []

  /** One line's words; `floor` the block it is under. */
  read(t: readonly string[], at: number, plain: PlainNumbers, floor: string | null): void {
    this.entries.push(overallOfWords(t, at, plain, floor))
  }

  /**
   * Each line checked against `plan`, the plan as drawn; null when it cannot be read, and the
   * lines are then left to what else is wrong with it.
   */
  finish(plan: FloorPlan | null): { problems: OverallNote[]; guesses: string[] } {
    const problems: OverallNote[] = []
    const guesses: string[] = []
    if (this.entries.length === 0 || plan === null) return { problems, guesses }
    const index = indexPlan(plan)
    for (const words of this.entries) {
      try {
        guesses.push(english(checkRow(words, plan, index)))
      } catch (error) {
        if (!(error instanceof OverallRefused)) throw error
        problems.push({ code: 'rooms/overall', line: words.line, message: english(atLine(words.line, error.sentence)) })
      }
    }
    return { problems, guesses: problems.length === 0 ? guesses : [] }
  }
}
