/**
 * A row of rooms given a new count (WRT-96): the `rooms` line of the row (each line that writes it,
 * one a floor) given the new count, the text written again before and after, and the answer: the
 * width each room gets, the row's length and what the new count breaks.
 *
 * A row that fills a length keeps it, so each room comes out narrower or wider; a row of stated
 * widths keeps them, so the row comes out longer or shorter. `keep` says otherwise: `width` makes a
 * filling row's rooms as wide as they were (its `*` becomes that width and `fill` goes), `length`
 * makes a row of stated widths fill the length it had (its width becomes `*` with `fill`).
 *
 * Pure: text in, text and the answer out, or `RowRefused` with the reason.
 */
import { english, joined, num, said } from '../messages/say'
import { tolerance } from '../geometry/tolerances'
import { compileRoomsText, REPEAT_MAX, type CompileOptions, type RoomRowFigures, type RoomsResult } from './compile'
import { ROOM_ROW_LINE_WORDS, roomRowId, roomRowOpeningId } from './roomRows'
import { f2, quotedWordsOf, wordsOf, type LineWord } from './words'

/** What a respacing keeps when the line does not say: each room's width or the row's length. */
export const RESPACE_KEEPS = ['width', 'length'] as const
export type RespaceKeep = (typeof RESPACE_KEEPS)[number]

/** A respacing refused, in Grid's words: the row is not in the text, or the count is no count. */
export class RowRefused extends Error {
  override readonly name = 'RowRefused'
}

/** One line of a row, before and after: null where that text is refused. */
export interface RowRespaced {
  readonly line: number
  readonly row: string
  readonly before: RoomRowFigures | null
  readonly after: RoomRowFigures | null
}

export interface RespaceDone {
  /** The text with the row's lines given the new count. */
  readonly text: string
  readonly rows: readonly RowRespaced[]
  /** What the new count breaks, one sentence each: lines naming rooms taken off, rooms narrower, a row longer, every problem and new warning of the text. */
  readonly breaks: readonly string[]
  /** The text written again. Its plan is null when it is refused. */
  readonly result: RoomsResult
  /** The text as it was, written again, for its figures. */
  readonly before: RoomsResult
}

const SPLIT = /\r\n|\r|\n/
const metres = (v: number): string => String(Math.round(v * 10000) / 10000)
/** A word of a line written back as it was: in quotes when it was, in the mark it does not hold. */
const written = (w: LineWord): string => (w.quoted || w.text === '' ? (w.text.includes('"') ? `'${w.text}'` : `"${w.text}"`) : w.text)

/** The words of a line, or none when it cannot be read (the writing says why). */
function wordsOrNone(line: string, at: number): string[] {
  try {
    return wordsOf(line, at)
  } catch {
    return []
  }
}

/** The line's words as written, with its size along the row and its fill changed. */
function resized(line: string, at: number, along: 'width' | 'depth', to: { size: string } | { star: true; fill: string }): string {
  const hash = commentAt(line)
  const t = quotedWordsOf(hash < 0 ? line : line.slice(0, hash), at, true).map((w) => ({ ...w }))
  const out: LineWord[] = []
  let done = false
  for (let i = 0; i < t.length; i++) {
    const w = t[i]!
    if (!w.quoted && w.text === 'fill' && i > 4) {
      i++
      continue
    }
    const joinedSize = !done && !w.quoted && i > 4 ? /^([0-9.+\-*/()]+|\*)x([0-9.+\-*/()]+|\*)$/.exec(w.text) : null
    const spread = !done && !w.quoted && i > 4 && ['x', '×', 'by'].includes(t[i + 1]?.text ?? '') && t[i + 2] !== undefined
    if (joinedSize === null && !spread) {
      out.push(w)
      continue
    }
    const [wd, dd] = joinedSize !== null ? [joinedSize[1]!, joinedSize[2]!] : [w.text, t[i + 2]!.text]
    const value = 'size' in to ? to.size : '*'
    const [nw, nd] = along === 'width' ? [value, dd] : [wd, value]
    out.push({ text: nw, quoted: false }, { text: 'x', quoted: false }, { text: nd, quoted: false })
    if ('fill' in to) out.push({ text: 'fill', quoted: false }, { text: to.fill, quoted: false })
    if (joinedSize === null) i += 2
    done = true
  }
  const lead = /^\s*/.exec(line)![0]
  return `${lead}${out.map(written).join(' ')}${hash < 0 ? '' : ` ${line.slice(hash)}`}`
}

/** Where a line's comment starts, outside quotes, or -1. */
function commentAt(line: string): number {
  let quote: string | null = null
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    if (quote !== null) {
      if (c === '\\') i++
      else if (c === quote) quote = null
    } else if ((c === '"' || c === "'") && !/[0-9]/.test(line[i - 1] ?? '')) quote = c
    else if (c === '#') return i
  }
  return -1
}

/** The rows a text writes, by id, for a refusal that names them. */
function rowsOf(lines: readonly string[]): string[] {
  const ids = lines.map((line, i) => wordsOrNone(line, i + 1)).filter((t) => ROOM_ROW_LINE_WORDS.includes(t[0] ?? '') && t[1] !== undefined).map((t) => t[1]!)
  return [...new Set(ids)]
}

/**
 * The row `row` of the rooms text given `count` rooms, with what it keeps (`keep`, else what its
 * line says), the text written again before and after it and what the change breaks.
 */
export function respaceRoomRow(text: string, row: string, count: number, options: { readonly keep?: RespaceKeep; readonly compile?: CompileOptions } = {}): RespaceDone {
  if (!(Number.isInteger(count) && count >= 1 && count <= REPEAT_MAX)) throw new RowRefused(english(said('rooms.respace.count', { count: String(count), max: REPEAT_MAX })))
  const lines = text.split(SPLIT)
  const at = lines.flatMap((line, i) => {
    const t = wordsOrNone(line, i + 1)
    return ROOM_ROW_LINE_WORDS.includes(t[0] ?? '') && t[1] === row ? [i + 1] : []
  })
  if (at.length === 0) {
    const rows = rowsOf(lines)
    throw new RowRefused(english(said('rooms.respace.noRow', { row, rows: rows.length === 0 ? said('rooms.respace.noRows') : said('rooms.respace.rows', { rows: joined(rows.map((r) => `'${r}'`), 'join.comma', 'join.and') }) })))
  }
  const before = compileRoomsText(text, options.compile ?? {})
  const figuresAt = (result: RoomsResult, line: number): RoomRowFigures | null => result.roomRows?.find((r) => r.line === line) ?? null
  const changed = [...lines]
  for (const line of at) {
    const was = figuresAt(before, line)
    let now = lines[line - 1]!.replace(/^(\s*\S+\s+\S+\s+)(\S+)/, `$1${count}`)
    if (was !== null && options.keep !== undefined) {
      const along = was.runs === 'east' || was.runs === 'west' ? 'width' : 'depth'
      if (options.keep === 'width' && was.fill !== null) now = resized(now, line, along, { size: metres(was.size) })
      if (options.keep === 'length' && was.fill === null) now = resized(now, line, along, { star: true, fill: metres(was.length) })
    }
    changed[line - 1] = now
  }
  const newText = changed.join(text.match(SPLIT)?.[0] ?? '\n')
  const result = compileRoomsText(newText, options.compile ?? {})
  const rows: RowRespaced[] = at.map((line) => ({ line, row, before: figuresAt(before, line), after: figuresAt(result, line) }))
  const breaks: string[] = []
  // A line naming a room, or its door, that the row no longer has.
  const gone = new Set<string>()
  for (const r of rows) {
    const was = r.before?.count ?? 0
    for (let k = count + 1; k <= was; k++) for (const id of [roomRowId(row, k), roomRowOpeningId(row, k, 'door'), roomRowOpeningId(row, k, 'opening')]) gone.add(id)
  }
  if (gone.size > 0) {
    changed.forEach((line, i) => {
      if (at.includes(i + 1)) return
      for (const room of new Set(wordsOrNone(line, i + 1).filter((w) => gone.has(w)))) breaks.push(english(said('rooms.respace.gone', { at: i + 1, room, row, count })))
    })
  }
  for (const r of rows) {
    if (r.before === null || r.after === null) continue
    const near = tolerance('joint')
    if (r.after.width < r.before.width - near) breaks.push(english(said('rooms.respace.narrower', { line: r.line, row, width: num(f2(r.after.width)), by: num(f2(r.before.width - r.after.width)) })))
    if (r.after.length > r.before.length + near) breaks.push(english(said('rooms.respace.longer', { line: r.line, row, length: num(f2(r.after.length)), by: num(f2(r.after.length - r.before.length)) })))
  }
  // Every problem of the text as respaced, and each warning it did not have before.
  const had = new Set(before.warnings.map((w) => `${w.code}\u0000${w.message}`))
  for (const p of result.problems) breaks.push(p.message)
  for (const w of result.warnings) if (!had.has(`${w.code}\u0000${w.message}`)) breaks.push(w.message)
  return { text: newText, rows, breaks: [...new Set(breaks)], result, before }
}

/** The answer's line for each row respaced: its figures before and after, or that it is refused. */
export function respacedLines(done: RespaceDone, count: number): string[] {
  return done.rows.map((r) => {
    const was = r.before?.count ?? 0
    if (r.after === null || done.result.plan === null) return english(said('rooms.respace.rowRefused', { line: r.line, row: r.row, was, count }))
    return english(
      said('rooms.respace.row', {
        line: r.line, row: r.row, was, count,
        width: num(f2(r.after.width)), wasWidth: num(f2(r.before?.width ?? 0)),
        depth: num(f2(r.after.depth)),
        length: num(f2(r.after.length)), wasLength: num(f2(r.before?.length ?? 0)),
      })
    )
  })
}
