/**
 * WRT-106: a projection on a wall in rooms text: a chimney breast, a boxed riser, a pier.
 *
 *   projection <id> ["<label>"] in <room> <side>, centred | <m> from <end>, <w> wide, <d> deep
 *              [through <floor>] [height <h>]
 *
 * `chimney` and `breast` start the same line. `<side>` is the room's face looking that way, or
 * `<side>.<k>` when more than one does, counted from the west, then the south, as an opening's
 * side is. The projection stands against that face, `<w>` along it and `<d>` into the room,
 * `centred` on it or its near edge `<m>` from the face's end toward `<end>`.
 *
 * It is a square column of the plan (C25) on the room's floor, its middle half its depth in from
 * the face, turned with the face when the face is not square to the drawing: so it is drawn, taken
 * off the room's floor area and out of a corridor's clear width, rises `through` the floors
 * written, and reads back as a column line, while the wall behind it stays one wall. The rooms
 * are drawn first: the line is placed once its floor's rooms are.
 *
 * Pure: words in, columns out, or the reason there are none.
 */
import { DEFAULT_FLOOR_ID, type Column } from '../types/floorplan'
import { tolerance } from '../geometry/tolerances'
import { english, said, type MessageKey, type Values } from '../messages/say'
import { likelyMeant } from '../types/nearest'
import { isNumberWord, numberOf, RoomsStop, type LineWord, type PlainNumbers } from './words'

type P = readonly [number, number]

/** The first words of the lines this file reads. */
export const PROJECTION_LINE_WORDS: readonly string[] = ['projection', 'chimney', 'breast']

/** A projection line's form, as its refusals show it. */
export const PROJECTION_LINE_FORM = 'projection <id> ["<label>"] in <room> <side>, centred | <m> from <end>, <w> wide, <d> deep [through <floor>] [height <h>]'

const SIDES: Readonly<Record<string, P>> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] }

/** What a projection line says. */
export interface ProjectionWords {
  readonly id: string
  readonly label?: string
  readonly room: string
  readonly side: string
  readonly k: number | null
  readonly from: { readonly dist: number; readonly end: string } | null
  readonly width: number
  readonly depth: number
  readonly through?: string
  readonly height?: number
}

/** A note on the projection lines, as the compiler records its others. */
export interface ProjectionNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

const sentence = (key: MessageKey, values: Values): string => {
  const text = english(said(key, values))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The words of a projection line, refused with its form when they are not one. */
export function projectionOfWords(t: readonly string[], quoted: readonly LineWord[], at: number, plain: PlainNumbers): ProjectionWords {
  const refuse = (word: string): never => {
    throw new RoomsStop('rooms/syntax', english(said('rooms.projection.form', { line: at, word, form: PROJECTION_LINE_FORM })), at)
  }
  const id = t[1]
  if (id === undefined || quoted[1]?.quoted === true || id === 'in') return refuse(t[0]!)
  let i = 2
  const label = quoted[2]?.quoted === true ? quoted[2].text : undefined
  if (label !== undefined) i++
  if (t[i] !== 'in' || t[i + 1] === undefined || t[i + 2] === undefined) return refuse(t[i] ?? id)
  const room = t[i + 1]!
  const sideWord = t[i + 2]!
  const [side, kWord] = sideWord.split('.') as [string, string | undefined]
  const k = kWord === undefined ? null : Number(kWord)
  if (!Object.hasOwn(SIDES, side) || (k !== null && (!Number.isInteger(k) || k < 1))) return refuse(sideWord)
  i += 3
  let from: ProjectionWords['from'] = null
  let centred = false
  let width: number | undefined
  let depth: number | undefined
  let through: string | undefined
  let height: number | undefined
  while (i < t.length) {
    const w = t[i]!
    const next = t[i + 1]
    if (w === 'centred' || w === 'centered') {
      centred = true
      i++
    } else if (isNumberWord(w) && next === 'from' && Object.hasOwn(SIDES, t[i + 2] ?? '')) {
      from = { dist: numberOf(w, at, plain), end: t[i + 2]! }
      i += 3
    } else if (isNumberWord(w) && next === 'wide') {
      width = numberOf(w, at, plain)
      i += 2
    } else if (isNumberWord(w) && next === 'deep') {
      depth = numberOf(w, at, plain)
      i += 2
    } else if (w === 'through' && next !== undefined) {
      through = next
      i += 2
    } else if (w === 'height' && next !== undefined && isNumberWord(next)) {
      height = numberOf(next, at, plain)
      i += 2
    } else return refuse(w)
  }
  if (width === undefined || depth === undefined || width <= 0 || depth <= 0 || (from === null && !centred) || (from !== null && centred)) return refuse(t[0]!)
  return { id, ...(label === undefined ? {} : { label }), room, side, k, from, width, depth, ...(through === undefined ? {} : { through }), ...(height === undefined ? {} : { height }) }
}

/** A figure as a plan file holds it, so the same words give the same column to the bit. */
const settled = (v: number): number => Math.round(v * 1e9) / 1e9 + 0

/**
 * The column a projection's words stand against a room's face, the room's outline counter-clockwise
 * by its inside faces; or the message key and values that say why it cannot.
 */
export function projectionColumn(words: ProjectionWords, poly: readonly P[], floor: string): Column | { key: MessageKey; values: Values } {
  const dir = SIDES[words.side]!
  const faces: Array<{ p: P; q: P }> = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!
    const q = poly[(i + 1) % poly.length]!
    const L = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (L <= tolerance('joint')) continue
    const n: P = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]
    // The face looks that way when no other side looks more so.
    const best = Object.values(SIDES).reduce((b, s) => Math.max(b, n[0] * s[0] + n[1] * s[1]), -Infinity)
    if (n[0] * dir[0] + n[1] * dir[1] >= best - tolerance('parallel')) faces.push({ p, q })
  }
  const values = { id: words.id, room: words.room, side: words.side }
  if (faces.length === 0) return { key: 'rooms.projection.noSide', values }
  const mid = (f: { p: P; q: P }): P => [(f.p[0] + f.q[0]) / 2, (f.p[1] + f.q[1]) / 2]
  faces.sort((a, b) => mid(a)[0] - mid(b)[0] || mid(a)[1] - mid(b)[1])
  if (words.k === null && faces.length > 1) return { key: 'rooms.projection.sides', values: { ...values, count: faces.length } }
  const face = faces[(words.k ?? 1) - 1]
  if (face === undefined) return { key: 'rooms.projection.sides', values: { ...values, count: faces.length } }
  const L = Math.hypot(face.q[0] - face.p[0], face.q[1] - face.p[1])
  const u: P = [(face.q[0] - face.p[0]) / L, (face.q[1] - face.p[1]) / L]
  const inward: P = [-u[1], u[0]]
  let along: number
  if (words.from === null) along = L / 2
  else {
    const toward = SIDES[words.from.end]!
    const across = u[0] * toward[0] + u[1] * toward[1]
    if (Math.abs(across) <= tolerance('parallel')) return { key: 'rooms.projection.end', values: { ...values, end: words.from.end } }
    // Measured from the face's end toward `end`, to the projection's near edge.
    along = across > 0 ? L - words.from.dist - words.width / 2 : words.from.dist + words.width / 2
  }
  const near = tolerance('joint')
  if (along - words.width / 2 < -near || along + words.width / 2 > L + near) return { key: 'rooms.projection.past', values: { ...values, width: words.width, length: settled(L) } }
  const at: P = [face.p[0] + u[0] * along + inward[0] * (words.depth / 2), face.p[1] + u[1] * along + inward[1] * (words.depth / 2)]
  const squareX = Math.abs(u[1]) <= tolerance('parallel')
  const squareY = Math.abs(u[0]) <= tolerance('parallel')
  let turn = (Math.atan2(u[1], u[0]) * 180) / Math.PI
  turn = ((turn % 180) + 180) % 180
  if (turn > 90) turn -= 180
  return {
    id: words.id,
    shape: 'square',
    width: settled(squareY ? words.depth : words.width),
    depth: settled(squareY ? words.width : words.depth),
    at: [settled(at[0]), settled(at[1])],
    ...(squareX || squareY ? {} : { turn: settled(turn) }),
    ...(words.height === undefined ? {} : { height: words.height }),
    ...(floor === DEFAULT_FLOOR_ID ? {} : { floor }),
    ...(words.through === undefined ? {} : { through: words.through }),
    ...(words.label === undefined ? {} : { label: words.label }),
  }
}

/** The projection lines of a text, read under their floors and placed once the rooms are drawn. */
export class ProjectionLines {
  private readonly entries: Array<{ readonly line: number; readonly floor: string | null; readonly words: ProjectionWords }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  read(t: readonly string[], quoted: readonly LineWord[], at: number, plain: PlainNumbers, floor: string | null): void {
    this.entries.push({ line: at, floor, words: projectionOfWords(t, quoted, at, plain) })
  }

  /**
   * The columns the lines stand against their rooms' faces: `rooms` gives a room's outline and its
   * floor's id by the floor a line is under and the room's id (with the ids it might mean), `taken`
   * the ids the plan uses already, `floors` its floors' ids.
   */
  finish(rooms: (floor: string | null, room: string) => { poly: readonly P[]; floor: string } | { known: readonly string[] }, taken: ReadonlySet<string>, floors: readonly string[]): { columns: Column[]; problems: ProjectionNote[] } {
    const columns: Column[] = []
    const problems: ProjectionNote[] = []
    const ids = new Set<string>()
    for (const { line, floor, words } of this.entries) {
      const note = (key: MessageKey, values: Values, code = 'rooms/projection'): void => {
        problems.push({ code, line, message: sentence(key, { line, ...values }) })
      }
      if (ids.has(words.id) || taken.has(words.id)) {
        note('rooms.projection.taken', { id: words.id }, 'rooms/duplicate-id')
        continue
      }
      ids.add(words.id)
      const found = rooms(floor, words.room)
      if ('known' in found) {
        const meant = likelyMeant(words.room, found.known)
        note('rooms.projection.unknownRoom', { id: words.id, room: words.room, meant: meant === null ? '' : said('rooms.projection.meant', { meant }) }, 'rooms/unknown-room')
        continue
      }
      if (words.through !== undefined && floors.length > 0 && !floors.includes(words.through)) {
        note('rooms.projection.unknownFloor', { id: words.id, floor: words.through, floors: floors.join(', ') }, 'rooms/unknown-floor')
        continue
      }
      const made = projectionColumn(words, found.poly, found.floor)
      if ('key' in made) note(made.key, made.values)
      else columns.push(made)
    }
    return { columns, problems }
  }
}
