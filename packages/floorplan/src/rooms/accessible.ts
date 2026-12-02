/**
 * WRT-107: the rooms and routes that need to be accessible (C14, the plan's `accessible`) written
 * in rooms text and through `grid_mark_accessible`: one reading of the words, so a line and the
 * tool mark the same thing.
 *
 *   room ... accessible                               at the end of the line (before or after a mark)
 *   accessible <room> [<room> ...]
 *   route accessible [from <room>] to <room>          also written `accessible route ...`
 *
 * A route with no `from` is from the entrance. The ids are set on the plan's once it is written (a
 * room written on two floors has its floor's id in front on the second), the rooms and the routes
 * each in the order of their lines. An id that is no room is kept and said, never refused (C14):
 * `grid_measure what=access` says it and measures the rest. It is a mark of what is needed, never
 * a finding: no line says a room or a way is accessible.
 *
 * Pure: words in, the plan's `accessible` out.
 */
import type { Accessible, AccessibleRoute, FloorPlan } from '../types/floorplan'
import { english, said } from '../messages/say'
import { RoomsStop, wordsOf } from './words'

/** The forms of the lines this file reads, as their refusals show them. */
export const ACCESSIBLE_LINE_FORM = 'accessible <room> [<room> ...]'
export const ACCESSIBLE_ROUTE_FORM = 'route accessible [from <room>] to <room>'

/** The word that marks a room line's room, and starts an accessible line. */
const WORD = 'accessible'

/** Whether a line is an accessible line or an accessible route line, never a drawn route (`notes.ts`). */
export function isAccessibleLine(t: readonly string[]): boolean {
  return t[0] === WORD || (t[0] === 'route' && t[1] === WORD)
}

/** What one line or call says: rooms, or one route. */
export type AccessibleWords = { readonly rooms: readonly string[]; readonly route?: undefined } | { readonly route: AccessibleRoute; readonly rooms?: undefined }

const stop = (at: number, sentence: ReturnType<typeof said>): never => {
  throw new RoomsStop('rooms/accessible', at > 0 ? english(said('rooms.accessible.atLine', { line: at, said: sentence })) : english(sentence), at > 0 ? at : null)
}

/** One line's words. Refused with its form. */
export function accessibleOfWords(t: readonly string[], at = 0): AccessibleWords {
  const route = t[0] === 'route' || t[1] === 'route'
  if (!route) {
    // `accessible a,b` names the same rooms as `accessible a b`.
    const rooms = t.slice(1).flatMap((w) => w.split(',')).filter((w) => w !== '')
    if (t[0] !== WORD || rooms.length === 0) return stop(at, said('rooms.accessible.usage', { form: ACCESSIBLE_LINE_FORM, route: ACCESSIBLE_ROUTE_FORM }))
    return { rooms }
  }
  const rest = t.slice(2)
  const from = rest[0] === 'from' ? rest[1] : undefined
  const k = from === undefined ? 0 : 2
  if (rest[k] !== 'to' || rest[k + 1] === undefined || rest.length !== k + 2 || (rest[0] === 'from' && from === undefined)) return stop(at, said('rooms.accessible.routeUsage', { form: ACCESSIBLE_ROUTE_FORM }))
  return { route: { ...(from === undefined ? {} : { from }), to: rest[k + 1]! } }
}

/** One line of rooms text read as an accessible line (the tool's `lines`). */
export function accessibleOfLine(line: string): AccessibleWords {
  const t = wordsOf(line, 0)
  if (!isAccessibleLine(t)) return stop(0, said('rooms.accessible.usage', { form: ACCESSIBLE_LINE_FORM, route: ACCESSIBLE_ROUTE_FORM }))
  return accessibleOfWords(t, 0)
}

/** The words before which `accessible` names a room, never marks one: `east of accessible`. */
const NAMING_WORDS: ReadonlySet<string> = new Set(['of', 'until', 'near', 'open', 'into', 'between', 'and', 'in', 'from', 'id', 'dept', 'type', 'number', 'first-wall', 'under', 'through'])

/** A room line's words with `accessible` at their end taken off, and whether it was there. `first` is the first word that may be it. */
export function takeAccessibleWord(t: readonly string[], first: number): { readonly words: string[]; readonly accessible: boolean } {
  const last = t.length - 1
  if (last >= first && t[last] === WORD && !NAMING_WORDS.has(t[last - 1] ?? '')) return { words: t.slice(0, last), accessible: true }
  return { words: [...t], accessible: false }
}

// ---------------------------------------------------------------------------------------------
// Read back

/** The plan's accessible mark as rooms text writes it: its rooms on one line, a route line each. */
export function accessibleLines(plan: Pick<FloorPlan, 'accessible'>): string[] {
  const mark = plan.accessible
  if (mark === undefined) return []
  return [...((mark.rooms ?? []).length === 0 ? [] : [`accessible ${mark.rooms!.join(' ')}`]), ...(mark.routes ?? []).map((r) => ['route', WORD, ...(r.from === undefined ? [] : ['from', r.from]), 'to', r.to].join(' '))]
}

// ---------------------------------------------------------------------------------------------
// The lines of one text

/** A note on the lines, as the compiler records its others. */
export interface AccessibleNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

/**
 * The accessible marks of one rooms text: rooms marked on their own lines, with the floor they are
 * written on, and accessible lines, set on the plan's ids once it is written (`finish`). `F` is
 * the compiler's floor.
 */
export class AccessibleLines<F> {
  private readonly rooms: Array<{ readonly line: number; readonly id: string; readonly floor: F | null; readonly blockFloor: string | null }> = []
  private readonly routes: Array<{ readonly line: number; readonly route: AccessibleRoute; readonly blockFloor: string | null }> = []

  get written(): boolean {
    return this.rooms.length > 0 || this.routes.length > 0
  }

  /** A room line ending `accessible`: the room of that id written on `floor`. */
  onRoom(id: string, floor: F, at: number): void {
    this.rooms.push({ line: at, id, floor, blockFloor: null })
  }

  /** An accessible or accessible route line; `blockFloor` the floor block it is under, whose ids it names first. */
  read(t: readonly string[], at: number, blockFloor: string | null): void {
    const words = accessibleOfWords(t, at)
    if (words.route !== undefined) this.routes.push({ line: at, route: words.route, blockFloor })
    else for (const id of words.rooms) this.rooms.push({ line: at, id, floor: null, blockFloor })
  }

  /** The plan's `accessible`, and a warning for each id that is no room of the plan. `idOf` gives the plan's id of a room written on a floor. */
  finish(plan: Pick<FloorPlan, 'rooms'>, idOf: (floor: F, id: string) => string): { accessible?: Accessible; warnings: AccessibleNote[]; guesses: string[] } {
    const warnings: AccessibleNote[] = []
    if (!this.written) return { warnings, guesses: [] }
    const known = new Set(plan.rooms.map((r) => r.id))
    const named = (id: string, line: number, blockFloor: string | null): string => {
      // The plan's id as written; else, a room written on the floor of the block the line is under, under the id that floor gave it.
      const own = blockFloor !== null && !known.has(id) && known.has(`${blockFloor}-${id}`) ? `${blockFloor}-${id}` : id
      if (!known.has(own)) warnings.push({ code: 'rooms/accessible', line, message: english(said('rooms.accessible.noRoom', { line, room: own })) })
      return own
    }
    const rooms = [...this.rooms].sort((a, b) => a.line - b.line).map((r) => (r.floor !== null ? idOf(r.floor, r.id) : named(r.id, r.line, r.blockFloor)))
    const routes = this.routes.map(({ line, route, blockFloor }) => ({ ...(route.from === undefined ? {} : { from: named(route.from, line, blockFloor) }), to: named(route.to, line, blockFloor) }))
    const accessible: Accessible = { ...(rooms.length === 0 ? {} : { rooms }), ...(routes.length === 0 ? {} : { routes }) }
    return { accessible, warnings, guesses: [english(said('rooms.accessible.kept', { rooms: rooms.length, routes: routes.length }))] }
  }
}
