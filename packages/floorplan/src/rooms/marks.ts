/**
 * WRT-107: where a value came from (C8, the plan's `marks`) written in rooms text and through
 * `grid_mark_source`: one reading of the words, so a line and the tool mark the same thing.
 *
 *   room ... <given|measured|scanned|assumed> [<value> ...] [within <m>]       at the end of the line
 *   door|window|opening ... <given|measured|scanned|assumed> [<value> ...] [within <m>]
 *   mark <room|door|window|opening|wall|floor|item> <id> <source> [<value> ...] [within <m>]
 *
 * With no value the mark is on the whole part (a room's size and place, a door as a whole); with
 * values, one mark on each (`assumed width height`), each a value `MARKED_VALUES` allows for the
 * part. `within` is how sure it is, in metres, on a length. The words go at the end of a room or
 * opening line, so they never shadow the line's own words (`height 2.6 assumed height`): a source
 * word anywhere else on it is refused with the form.
 *
 * The marks are set on the plan's ids once it is written (a room written on two floors has its
 * floor's id in front on the second), in the order of their lines. A mark line naming a part the
 * plan does not have is kept and said, as `grid_check` says it, so a read-back loses nothing.
 * Nothing is drawn or placed from a mark: the working look draws what is assumed dashed, and the
 * check lists it to confirm.
 *
 * Pure: words in, the plan's `marks` out, or the reason there are none.
 */
import { MARK_SOURCES, MARKED_VALUES, MarkSchema, DEFAULT_FLOOR_ID, type FloorPlan, type Mark, type MarkedPart, type MarkSource } from '../types/floorplan'
import { english, joined, said, type Said } from '../messages/say'
import { metres, numberOf, PLAIN_METRES, RoomsStop, wordsOf, type PlainNumbers } from './words'

/** The first word of the lines this file reads. */
export const MARK_LINE_WORDS: readonly string[] = ['mark']

/** The words a mark line names its part by: a door or a window is an opening. */
const PART_WORDS: Readonly<Record<string, MarkedPart>> = { room: 'room', door: 'opening', window: 'opening', opening: 'opening', wall: 'wall', floor: 'floor', item: 'item' }

/** A mark line's form, as its refusals show it. */
export const MARK_LINE_FORM = 'mark <room|door|window|opening|wall|floor|item> <id> <given|measured|scanned|assumed> [<value> ...] [within <m>]'

/** What a line's end or a call says about where a part's values came from. */
export interface MarkWords {
  readonly source: MarkSource
  /** The values it is about; none for the whole part. */
  readonly values: readonly string[]
  /** How sure it is, in metres. */
  readonly within?: number
}

/** What a mark line or a call says: the part, by its kind and id, and the mark. */
export interface MarkLineWords extends MarkWords {
  readonly part: MarkedPart
  readonly id: string
}

const isSource = (word: string): word is MarkSource => (MARK_SOURCES as readonly string[]).includes(word)
const valuesOf = (part: MarkedPart): readonly string[] => MARKED_VALUES[part]

/** The words before which a source word is a name or an id, never a mark: `east of given`. */
const NAMING_WORDS: ReadonlySet<string> = new Set(['of', 'until', 'near', 'open', 'into', 'between', 'and', 'in', 'from', 'id', 'dept', 'type', 'number', 'seen', 'first-wall', 'under', 'through'])

const stop = (at: number, sentence: Said): never => {
  throw new RoomsStop('rooms/mark', at > 0 ? english(said('rooms.mark.atLine', { line: at, said: sentence })) : english(sentence), at > 0 ? at : null)
}

/** The tail `<source> [<value> ...] [within <m>]` of `t` from `first`, or null when it is not one. */
function tailOf(t: readonly string[], first: number, part: MarkedPart, at: number, plain: PlainNumbers): { readonly mark: MarkWords; readonly from: number } | null {
  let end = t.length
  let within: number | undefined
  if (end - 2 > first && t[end - 2] === 'within') {
    within = numberOf(t[end - 1]!, at, plain)
    if (!(within > 0)) stop(at, said('rooms.mark.within', { word: t[end - 1]! }))
    end -= 2
  }
  let k = end
  while (k - 1 > first && valuesOf(part).includes(t[k - 1]!) && !isSource(t[k - 1]!)) k--
  const source = t[k - 1]
  if (k - 1 < first || source === undefined || !isSource(source) || NAMING_WORDS.has(t[k - 2] ?? '')) return null
  return { mark: { source, values: t.slice(k, end), ...(within === undefined ? {} : { within }) }, from: k - 1 }
}

/**
 * A room or opening line's words with the mark at their end taken off, and the mark; the words as
 * they are and no mark when the line has none. `first` is the first word that may be one (after a
 * room's use, after an opening's id). Refused, naming the form, for a source word written anywhere
 * but at the end.
 */
export function takeMarkWords(t: readonly string[], part: MarkedPart, first: number, at: number, plain: PlainNumbers = PLAIN_METRES): { readonly words: string[]; readonly mark: MarkWords | null } {
  const tail = tailOf(t, first, part, at, plain)
  const rest = tail === null ? [...t] : t.slice(0, tail.from)
  const stray = rest.findIndex((w, k) => k >= first && isSource(w) && !NAMING_WORDS.has(rest[k - 1] ?? ''))
  if (stray >= 0) stop(at, said('rooms.mark.endOfLine', { word: rest[stray]!, part: partWord(part), values: joined(valuesOf(part), 'join.comma') }))
  return { words: rest, mark: tail?.mark ?? null }
}

const partWord = (part: MarkedPart): string | Said => (part === 'opening' ? said('rooms.mark.opening') : part)

/** One mark line's words, `mark` first. Refused with its form. */
export function markOfWords(t: readonly string[], at = 0, plain: PlainNumbers = PLAIN_METRES): MarkLineWords {
  const part = PART_WORDS[t[1] ?? '']
  const id = t[2]
  if (t[0] !== 'mark' || part === undefined || id === undefined || isSource(id)) return stop(at, said('rooms.mark.usage', { form: MARK_LINE_FORM }))
  if (!isSource(t[3] ?? '')) return stop(at, said('rooms.mark.usage', { form: MARK_LINE_FORM }))
  const tail = tailOf(t, 3, part, at, plain)
  if (tail === null || tail.from !== 3) {
    const word = t.slice(4).find((w) => !valuesOf(part).includes(w)) ?? t[3]!
    return stop(at, said('rooms.mark.value', { word, part: partWord(part), values: joined(valuesOf(part), 'join.comma') }))
  }
  return { part, id, ...tail.mark }
}

/** One line of rooms text read as a mark line (the tool's `lines`). */
export function markOfLine(line: string, plain: PlainNumbers = PLAIN_METRES): MarkLineWords {
  return markOfWords(wordsOf(line, 0), 0, plain)
}

/** The plan's records of one part's mark: one for the whole part, or one a value. Refused with the schema's reason. */
export function markRecords(part: MarkedPart, id: string, mark: MarkWords, at = 0): Mark[] {
  const values = mark.values.length === 0 ? [undefined] : mark.values
  return values.map((value) => {
    const read = MarkSchema.safeParse({ part, id, ...(value === undefined ? {} : { value }), source: mark.source, ...(mark.within === undefined ? {} : { tolerance: mark.within }) })
    if (read.success) return read.data
    const issue = read.error.issues[0]!
    return stop(at, said('rooms.mark.schema', { why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` }))
  })
}

/** The ids of each kind of part a plan has, for a mark to name. */
export function markedIds(plan: Pick<FloorPlan, 'walls' | 'rooms' | 'openings' | 'items' | 'floors'>): Record<MarkedPart, ReadonlySet<string>> {
  return {
    wall: new Set(plan.walls.map((w) => w.id)),
    room: new Set(plan.rooms.map((r) => r.id)),
    opening: new Set(plan.openings.map((o) => o.id)),
    floor: new Set([DEFAULT_FLOOR_ID, ...(plan.floors ?? []).map((f) => f.id)]),
    item: new Set((plan.items ?? []).map((i) => i.id)),
  }
}

// ---------------------------------------------------------------------------------------------
// Read back

/** The plan's marks as rooms text writes them: a mark line each, in order; nothing when it has none. */
export function markLines(plan: Pick<FloorPlan, 'marks' | 'openings'>): string[] {
  const openings = new Map(plan.openings.map((o) => [o.id, o.type]))
  return (plan.marks ?? []).map((mark) => {
    const type = openings.get(mark.id)
    const word = mark.part !== 'opening' ? mark.part : type === 'door' || type === 'window' ? type : 'opening'
    return ['mark', word, mark.id, mark.source, ...(mark.value === undefined ? [] : [mark.value]), ...(mark.tolerance === undefined ? [] : ['within', metres(mark.tolerance)])].join(' ')
  })
}

// ---------------------------------------------------------------------------------------------
// The marks of one text

/** A note on the lines, as the compiler records its others. */
export interface MarkNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

/**
 * The marks of one rooms text: each from the end of a room or opening line, with the floor its part
 * is written on, or from a mark line, in the order of their lines, set on the plan's ids once it is
 * written (`finish`). `F` is the compiler's floor.
 */
export class MarkLines<F> {
  private readonly entries: Array<{ readonly line: number; readonly part: MarkedPart; readonly id: string; readonly mark: MarkWords; readonly floor: F | null; readonly blockFloor: string | null }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  /** The mark at the end of a room or opening line, on the part of that id written on `floor`. */
  onPart(part: MarkedPart, id: string, floor: F, mark: MarkWords, at: number): void {
    this.entries.push({ line: at, part, id, mark, floor, blockFloor: null })
  }

  /** A mark line; `blockFloor` the floor block it is under, whose ids it names first. */
  read(t: readonly string[], at: number, plain: PlainNumbers, blockFloor: string | null): void {
    const words = markOfWords(t, at, plain)
    this.entries.push({ line: at, part: words.part, id: words.id, mark: words, floor: null, blockFloor })
  }

  /**
   * The plan's marks, in the order of their lines, and a warning for each mark line naming no part
   * of the plan. `idOf` gives the plan's id of a part written on a floor.
   */
  finish(plan: Pick<FloorPlan, 'walls' | 'rooms' | 'openings' | 'items' | 'floors'>, idOf: (floor: F, id: string) => string): { marks?: Mark[]; problems: MarkNote[]; warnings: MarkNote[]; guesses: string[] } {
    const problems: MarkNote[] = []
    const warnings: MarkNote[] = []
    if (this.entries.length === 0) return { problems, warnings, guesses: [] }
    const ids = markedIds(plan)
    const marks: Mark[] = []
    for (const entry of [...this.entries].sort((a, b) => a.line - b.line)) {
      let id = entry.floor !== null ? idOf(entry.floor, entry.id) : entry.id
      // The plan's id as written; else, a part written on the floor of the block the line is under, under the id that floor gave it.
      if (entry.floor === null && entry.blockFloor !== null && !ids[entry.part].has(id) && ids[entry.part].has(`${entry.blockFloor}-${id}`)) id = `${entry.blockFloor}-${id}`
      if (!ids[entry.part].has(id)) warnings.push({ code: 'rooms/mark', line: entry.line, message: english(said('rooms.mark.noPart', { line: entry.line, part: entry.part, id })) })
      try {
        marks.push(...markRecords(entry.part, id, entry.mark, entry.line))
      } catch (error) {
        if (!(error instanceof RoomsStop)) throw error
        problems.push({ code: error.code, line: error.line, message: error.message })
      }
    }
    const assumed = marks.filter((m) => m.source === 'assumed').length
    const guesses = problems.length > 0 ? [] : [english(said('rooms.mark.kept', { count: marks.length, assumed }))]
    return { ...(marks.length === 0 ? {} : { marks }), problems, warnings, guesses }
  }
}
