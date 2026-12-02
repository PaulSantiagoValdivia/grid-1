/**
 * A row of rooms by count (WRT-96): twenty cubicles along a corridor, the bedrooms on each side of
 * a hall, the classrooms of a floor, as one line of rooms text.
 *
 *   rooms <id> <n> "<name>" <use|-> <w> x <d> [inside|centre|outside] <where> [runs <side>]
 *         [fill <length> | fill <room>] [open to <room>] [<room words>] [door|opening to <room> [<opening words>]]
 *
 * Each room is written as its own room line would write it: `<id>-1` to `<id>-<n>`, named by the
 * name with `{n}` its number (a name without `{n}` takes the number after it). The first goes where
 * the line says (`<side> of <room>` or `at x,y`), each next one on the `runs` side of the one before
 * and lined up with it, so the wall between two is the one Grid works out for any two rooms. Left
 * out, a row placed north or south of a room, or at a point, runs east, one placed east or west of a
 * room runs north; a row running west (south) starts at the east (north) end of the room it is
 * placed beside. The size along the row may be `*` with `fill <length>`, or `fill <room>` (that
 * room's inside length along the row): the compiler works the width out so the row is that long,
 * walls between included. `open to <room>` opens every room to that room, as `open <room>` does
 * on a room line. A door or opening comes last: `door to <room>` and then the opening line's own
 * words, each room's door `<id>-<k>-door` between it and that room, `centred` unless the words
 * place it; the row's id among them names each room (`opens into cub`).
 *
 * Pure: words in, the room and opening lines' words out, or the reason there are none.
 */
import { english, joined, said, type MessageKey, type Values } from '../messages/say'
import { isNumberWord, RoomsStop } from './words'

/** The first word of the line this file reads. */
export const ROOM_ROW_LINE_WORDS: readonly string[] = ['rooms']

const SIDES = ['north', 'south', 'east', 'west'] as const
type Side = (typeof SIDES)[number]
const isSide = (word: string | undefined): word is Side => (SIDES as readonly string[]).includes(word ?? '')
const ACROSS: Readonly<Record<Side, readonly Side[]>> = { north: ['east', 'west'], south: ['east', 'west'], east: ['north', 'south'], west: ['north', 'south'] }
/** How each next room lines up with the one before: its south side for a row running east or west, its west side for one running north or south. */
const LINE_UP: Readonly<Record<Side, Side>> = { east: 'south', west: 'south', north: 'west', south: 'west' }
/** Where the first room goes along the room it is placed beside, for a row that runs that way: its start. */
const START: Readonly<Record<Side, Side>> = { east: 'west', west: 'east', north: 'south', south: 'north' }
const OPENING_WORDS: readonly string[] = ['door', 'opening']
const PLACE_WORDS: readonly string[] = ['centred', 'centered', 'center', 'centre', 'from']
/** The room line's own words, after which an `open` is a bare one. */
const BARE_AFTER: readonly string[] = ['height', 'walls', 'wall', 'tenure', 'type', 'floor', 'number', 'dept', 'facts', 'outdoor', 'conditioned', 'unconditioned', 'until', 'edge', 'inside', 'centre', 'center', 'outside']

/** A row line as written. */
export interface RoomRowWords {
  readonly id: string
  readonly count: number
  readonly name: string
  readonly use: string
  /** The size's two words, east-west by north-south, as written (`*` along the row when it fills). */
  readonly width: string
  readonly depth: string
  /** The way the row runs from its first room. */
  readonly runs: Side
  /** The size along the row is its width (east-west) for a row running east or west. */
  readonly along: 'width' | 'depth'
  /** What the row fills: a length's word, or a room by its id; null when each room has its width. */
  readonly fill: { readonly length: string } | { readonly room: string } | null
  /** The room the first is placed beside and on which side of it, or null for a row placed at a point. */
  readonly beside: { readonly side: Side; readonly room: string } | null
  /** The first room's place, as written (with `align` added for a row starting at the far end). */
  readonly place: readonly string[]
  /** Every other room word of the line, for each room. */
  readonly rest: readonly string[]
  /** `door` or `opening`, the room it leads to and its own words; null when the line gives none. */
  readonly opening: { readonly kind: string; readonly to: string; readonly words: readonly string[] } | null
}

/** One room of a row: its room line's words, and its opening line's words when it has one. */
export interface RoomRowLine {
  readonly room: readonly string[]
  readonly opening: readonly string[] | null
}

const stop = (code: string, at: number, key: MessageKey, values: Values): never => {
  throw new RoomsStop(code, english(said(key, { line: at, ...values })), at)
}
const form = (at: number, key: MessageKey, values: Values = {}): never => stop('rooms/syntax', at, key, { ...values, form: said('rooms.roomRow.form') })

/** The id of a row's room k, counted from 1. */
export const roomRowId = (row: string, k: number): string => `${row}-${k}`
/** The id of the door or opening of a row's room k. */
export const roomRowOpeningId = (row: string, k: number, kind: string): string => `${row}-${k}-${kind}`

/** The size words of a room line at `i`: `<w> x <d>` or `<w>x<d>`, with how many words they take, or null. */
function sizeAt(t: readonly string[], i: number): { w: string; d: string; n: number } | null {
  const joined = /^([0-9.+\-*/()]+|\*)x([0-9.+\-*/()]+|\*)$/.exec(t[i]!)
  if (joined) return { w: joined[1]!, d: joined[2]!, n: 1 }
  if (i + 2 < t.length && ['x', '×', 'by'].includes(t[i + 1]!) && (isNumberWord(t[i]!, true) || t[i] === '*')) return { w: t[i]!, d: t[i + 2]!, n: 3 }
  return null
}

/** The words of a `rooms` line (its words in plain letters, as `wordsOf` gives them), at most `max` rooms. */
export function roomRowOfWords(t: readonly string[], at: number, max: number): RoomRowWords {
  if (t.length < 5) form(at, 'rooms.roomRow.short')
  const id = t[1]!
  const countWord = t[2]!
  const count = isNumberWord(countWord) && /^[0-9]+$/.test(countWord) ? Number(countWord) : Number.NaN
  if (!(Number.isInteger(count) && count >= 1 && count <= max)) form(at, 'rooms.roomRow.count', { word: countWord, max })
  const name = t[3]!
  const use = t[4]!
  // A door or opening comes last: every word after it is its own.
  const o = t.findIndex((w, k) => k > 4 && OPENING_WORDS.includes(w) && t[k + 1] === 'to')
  const words = o < 0 ? t.slice(5) : t.slice(5, o)
  let opening: RoomRowWords['opening'] = null
  if (o >= 0) {
    const to = t[o + 2]
    if (to === undefined) form(at, 'rooms.roomRow.door', { word: t[o]! })
    opening = { kind: t[o]!, to: to!, words: t.slice(o + 3) }
  }
  let size: { w: string; d: string } | null = null
  let runs: Side | null = null
  let fill: RoomRowWords['fill'] = null
  let beside: RoomRowWords['beside'] = null
  let placed = false
  let aligned = false
  let bare = false
  const place: string[] = []
  const rest: string[] = []
  const once = (taken: boolean, word: string): void => {
    if (taken) form(at, 'rooms.roomRow.twice', { row: id, word })
  }
  for (let i = 0; i < words.length; ) {
    const w = words[i]!
    const found: { w: string; d: string; n: number } | null = size === null ? sizeAt(words, i) : null
    if (found !== null) {
      size = found
      i += found.n
    } else if (w === 'runs') {
      once(runs !== null, w)
      if (!isSide(words[i + 1])) form(at, 'rooms.roomRow.runsWord', { word: words[i + 1] ?? '' })
      runs = words[i + 1] as Side
      i += 2
    } else if (w === 'fill') {
      once(fill !== null, w)
      const what = words[i + 1]
      if (what === undefined) form(at, 'rooms.roomRow.fillWord')
      fill = isNumberWord(what!) ? { length: what! } : { room: what! }
      i += 2
    } else if (w === 'open' && words[i + 1] === 'to' && words[i + 2] !== undefined) {
      rest.push('open', words[i + 2]!)
      i += 3
    } else if (w === 'open' && (words[i + 1] === undefined || BARE_AFTER.includes(words[i + 1]!))) {
      // A bare `open` is open to the room the row is placed beside, never to the room before each.
      bare = true
      i++
    } else if (w === 'at' && words[i + 1] !== undefined) {
      once(placed, w)
      placed = true
      place.push(w, words[i + 1]!)
      i += 2
    } else if (isSide(w) && words[i + 1] === 'of' && words[i + 2] !== undefined) {
      once(placed, `${w} of`)
      placed = true
      beside = { side: w, room: words[i + 2]! }
      place.push(w, 'of', words[i + 2]!)
      i += 3
    } else if (w === 'inside' && words[i + 2] === 'corner') {
      return stop('rooms/syntax', at, 'rooms.roomRow.inside', { row: id })
    } else if ((w === 'align' || w === 'shift') && words[i + 1] !== undefined) {
      if (w === 'align') aligned = true
      place.push(w, words[i + 1]!)
      i += 2
    } else {
      rest.push(w)
      i++
    }
  }
  if (size === null) return form(at, 'rooms.roomRow.noSize', { row: id })
  const way: Side = runs ?? (beside !== null && (beside.side === 'east' || beside.side === 'west') ? 'north' : 'east')
  if (beside !== null && !ACROSS[beside.side].includes(way)) {
    stop('rooms/syntax', at, 'rooms.roomRow.runs', { row: id, side: beside.side, ref: beside.room, runs: way, ways: joined([...ACROSS[beside.side]], 'join.or') })
  }
  const along = way === 'east' || way === 'west' ? 'width' : 'depth'
  const alongWord = along === 'width' ? size.w : size.d
  if (alongWord === '*' && fill === null) stop('rooms/size', at, 'rooms.roomRow.star', { row: id })
  if (alongWord !== '*' && fill !== null) stop('rooms/syntax', at, 'rooms.roomRow.fillSized', { row: id, size: alongWord })
  if (bare) {
    if (beside === null) stop('rooms/syntax', at, 'rooms.roomRow.openBare', { row: id })
    rest.push('open', beside!.room)
  }
  // A row running west or south starts at the east or north end of the room it is placed beside.
  if (beside !== null && !aligned && (way === 'west' || way === 'south')) place.push('align', START[way])
  return { id, count, name, use, width: size.w, depth: size.d, runs: way, along, fill, beside, place, rest, opening }
}

/**
 * The room and opening lines of a row, each room's size along the row `value` when it fills
 * (worked out by the compiler), else as written.
 */
export function roomRowLines(row: RoomRowWords, value: string | null): RoomRowLine[] {
  const out: RoomRowLine[] = []
  const [w, d] = row.along === 'width' ? [value ?? row.width, row.depth] : [row.width, value ?? row.depth]
  for (let k = 1; k <= row.count; k++) {
    const id = roomRowId(row.id, k)
    const name = row.name.includes('{n}') ? row.name.split('{n}').join(String(k)) : `${row.name} ${k}`
    const place = k === 1 ? row.place : [row.runs, 'of', roomRowId(row.id, k - 1), 'align', LINE_UP[row.runs]]
    const room = ['room', id, name, row.use, w, 'x', d, ...place, ...row.rest]
    let opening: string[] | null = null
    if (row.opening !== null) {
      const own = row.opening.words.map((x) => (x === row.id ? id : x.split('{n}').join(String(k))))
      const placed = own.some((x) => PLACE_WORDS.includes(x))
      opening = [row.opening.kind, roomRowOpeningId(row.id, k, row.opening.kind), 'between', id, 'and', row.opening.to, ...(placed ? [] : ['centred']), ...own]
    }
    out.push({ room, opening })
  }
  return out
}

/**
 * The answer's lines about a row's rooms or openings one by one (a door that did not say which way
 * it opens), said once for the row when they say the same of each: the ids as the first to the last.
 */
export function foldRowGuesses(guesses: readonly string[], rows: readonly { readonly line: number; readonly row: string }[]): string[] {
  if (rows.length === 0) return [...guesses]
  const out: string[] = []
  const groups = new Map<string, { at: number; ids: string[]; text: string }>()
  for (const text of guesses) {
    let key: string | null = null
    let id = ''
    for (const { line, row } of rows) {
      if (!text.startsWith(english(said('rooms.roomRow.lineMark', { line })))) continue
      const pattern = new RegExp(`'(${row.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-[0-9]+(?:-door|-opening)?)'`)
      const found = pattern.exec(text)
      if (found === null || text.slice(found.index + found[0].length).includes(`'${row}-`)) continue
      id = found[1]!
      key = `${line}\u0000${text.slice(0, found.index)}\u0000${text.slice(found.index + found[0].length)}\u0000${id.replace(/-[0-9]+(-door|-opening)?$/, '-#$1')}`
      break
    }
    if (key === null) {
      out.push(text)
      continue
    }
    const group = groups.get(key)
    if (group !== undefined) {
      group.ids.push(id)
      continue
    }
    const made = { at: out.length, ids: [id], text }
    groups.set(key, made)
    out.push(text)
  }
  for (const group of groups.values()) {
    if (group.ids.length < 2) continue
    const first = group.ids[0]!
    const range = english(said('rooms.roomRow.idRange', { first, last: group.ids[group.ids.length - 1]!, count: group.ids.length }))
    out[group.at] = group.text.replace(`'${first}'`, range)
  }
  return out
}
