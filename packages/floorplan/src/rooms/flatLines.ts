/**
 * WRT-105: rooms already written grouped into a flat (C18), in rooms text and through
 * `grid_group_flat`: one reading of the words, so a line and the tool group the same rooms.
 *
 *   flat <id> ["<name>"] rooms <room> <room> ...
 *
 * The rooms are named by their ids as written: on the floor the line is written on, else on the
 * one floor that has a room of that id (a home on two floors). A flat line makes a flat of no
 * type, as the plan's `flats` holds it; a flat type placed (`unit <name> flat ...`) stays the way
 * to write many homes of one type. A room is in one flat at most, and the walls between two flats
 * are separating walls (`separating.ts`).
 *
 * Pure: words in, a flat's words or the rooms it groups out, or a refusal naming the line.
 */
import { english, joined, said } from '../messages/say'
import { likelyMeant } from '../types/nearest'
import { quotedWordsOf, RoomsStop, type LineWord } from './words'

/** The first word of the lines this file reads. */
export const FLAT_LINE_WORDS: readonly string[] = ['flat']

/** A flat line's form, as its refusals show it. */
export const FLAT_LINE_FORM = 'flat <id> ["<name>"] rooms <room> <room> ...'

/** The tool that groups rooms of a plan already written into a flat. */
export const GROUP_FLAT_TOOL = 'grid_group_flat'

/** What a line or a call says about one flat. */
export interface FlatWords {
  readonly id: string
  readonly name?: string
  readonly rooms: readonly string[]
}

/** The words that start a line meant as a flat, which a flat line is offered for. */
const FLAT_MEANT: readonly string[] = ['apartment', 'dwelling', 'home', 'flats']

/** Whether a line starting with this word is meant as a flat line, and is refused with its form. */
export function meantAsFlat(word: string): boolean {
  return FLAT_MEANT.includes(word.toLowerCase())
}

/** The refusal for a flat written in a way Grid does not take, with the line's form and the tool. */
export function flatForm(line: number | null, problem: string): string {
  return english(said(line === null ? 'rooms.flat.formCall' : 'rooms.flat.form', { line: line ?? '', problem, form: FLAT_LINE_FORM, tool: GROUP_FLAT_TOOL }))
}

/** A flat line's words read: refused with its form when it is not one. */
export function flatOfWords(words: readonly LineWord[], at: number | null): FlatWords {
  const refuse = (key: 'rooms.flat.noId' | 'rooms.flat.noRooms' | 'rooms.flat.word', word = ''): never => {
    throw new RoomsStop('rooms/syntax', flatForm(at, english(said(key, { word }))), at)
  }
  const id = words[1]
  if (id === undefined || id.quoted || id.text === 'rooms') refuse('rooms.flat.noId')
  let i = 2
  const name = words[i]?.quoted === true ? words[i]!.text : undefined
  if (name !== undefined) i++
  if (words[i]?.text !== 'rooms' || words[i]?.quoted === true) {
    if (words[i] === undefined) refuse('rooms.flat.noRooms')
    refuse('rooms.flat.word', words[i]!.text)
  }
  // `rooms a,b,c` names the same rooms as `rooms a b c`.
  const rooms = words.slice(i + 1).flatMap((w) => w.text.split(',')).filter((id) => id !== '')
  if (rooms.length === 0) refuse('rooms.flat.noRooms')
  return { id: id!.text, ...(name === undefined ? {} : { name }), rooms }
}

/** One line of text read as a flat line (the tool's `lines`): refused with its form when it is not one. */
export function flatOfLine(line: string): FlatWords {
  const words = quotedWordsOf(line, 1)
  if (words[0]?.text !== 'flat') throw new RoomsStop('rooms/syntax', flatForm(null, english(said('rooms.flat.notFlat', { word: words[0]?.text ?? '' }))), null)
  return flatOfWords(words, null)
}

/** A floor as a flat line looks rooms up on it. */
export interface FlatFloor<R> {
  readonly id: string
  readonly rooms: ReadonlyMap<string, R>
}

/**
 * The rooms a flat line names, each with its floor: on the line's floor first, else the one floor
 * that has it. Refused for a room no floor has (with the nearest id), one on several floors but not
 * this one, one named twice, and one already in a flat (`inFlat` says which).
 */
export function flatRooms<R extends { readonly flat?: string }>(
  words: FlatWords,
  here: FlatFloor<R>,
  floors: readonly FlatFloor<R>[],
  at: number,
  inFlat: (key: string) => string
): Array<{ readonly floor: FlatFloor<R>; readonly room: R }> {
  const stop = (message: string, code = 'rooms/syntax'): never => {
    throw new RoomsStop(code, message, at)
  }
  const seen = new Set<string>()
  return words.rooms.map((id) => {
    if (seen.has(id)) stop(english(said('rooms.flat.twice', { line: at, flat: words.id, room: id })))
    seen.add(id)
    const on = here.rooms.has(id) ? [here] : floors.filter((fl) => fl.rooms.has(id))
    if (on.length === 0) {
      const ids = [...new Set(floors.flatMap((fl) => [...fl.rooms.keys()]))]
      const meant = likelyMeant(id, ids)
      stop(english(said('rooms.flat.unknownRoom', { line: at, flat: words.id, room: id, nearest: meant === null ? '' : said('rooms.flat.nearest', { nearest: meant }) })), 'rooms/unknown-room')
    }
    if (on.length > 1) stop(english(said('rooms.flat.manyFloors', { line: at, flat: words.id, room: id, floors: joined(on.map((fl) => fl.id), 'join.comma', 'join.and') })))
    const floor = on[0]!
    const room = floor.rooms.get(id)!
    if (room.flat !== undefined) stop(english(said('rooms.flat.inTwo', { line: at, flat: words.id, room: id, other: inFlat(room.flat) })))
    return { floor, room }
  })
}
