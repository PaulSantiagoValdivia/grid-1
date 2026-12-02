/**
 * Lengths taped on site recorded and taken off (WRT-97, `grid_record_taped`): a patch of the
 * plan's own `taped` list (C15), as every change is. The entries named are taken off first, by id
 * or by their place in the list (`#2`), then each new one is set on the plan by rooms text's one
 * reading of its words (`tapedEntry` in `rooms/taped.ts`), so a call and a `taped` line record the
 * same thing. One entry that cannot be set refuses the whole call, naming it, with nothing written.
 *
 * Nothing is drawn or placed from a taped length: the change's answer sets each against the
 * drawing, as every change's does.
 */
import { tapedEntry, tapedPlaceOf, TapedRefused, tapedWhat, type TapedWords } from '@ongrid/floorplan/rooms'
import { english, num, said, type Said } from '@ongrid/floorplan/messages'
import type { Taped } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

export interface TapedRequest {
  /** What to record, in order, each with where it came from, to lead a refusal (`lines[2]`, `The entry`): its words, or a raw record. */
  readonly add: readonly { readonly words?: TapedWords; readonly raw?: Taped; readonly from: string }[]
  /** Entries to take off: an id, or `#<n>`, the entry's place in the list from 1. */
  readonly remove: readonly string[]
  /** Every entry the plan keeps taken off first. */
  readonly replace: boolean
}

const listed = (words: readonly string[]): string => `${words.slice(0, 20).join(', ')}${words.length > 20 ? ` (+${words.length - 20})` : ''}`
const refuse = (sentence: Said): never => {
  throw new EditRefused(english(sentence))
}

/** An entry as the list and `remove` name it: its id, else its place. */
const labelOf = (entry: Taped, k: number): string => entry.id ?? `#${k + 1}`

/** The plan's taped lengths with the ones named taken off and the new ones set on the plan, a line for each. */
export function recordTaped(survey: Survey, request: TapedRequest): Patch {
  const plan = survey.plan
  const before = plan.taped ?? []
  if (request.add.length === 0 && request.remove.length === 0 && !request.replace) refuse(said('edit.taped.nothing'))
  const drop = new Set<number>()
  for (const which of request.remove) {
    const place = /^#(\d+)$/.exec(which)
    const k = place !== null ? Number(place[1]) - 1 : before.findIndex((e) => e.id === which)
    if (k < 0 || k >= before.length) refuse(before.length === 0 ? said('edit.taped.unknown.none', { which }) : said('edit.taped.unknown', { which, list: listed(before.map(labelOf)) }))
    drop.add(k)
  }
  const removed = request.replace ? before.map(labelOf) : before.flatMap((e, k) => (drop.has(k) ? [labelOf(e, k)] : []))
  const kept = request.replace ? [] : before.filter((_, k) => !drop.has(k))
  const ids = new Set(kept.flatMap((e) => (e.id === undefined ? [] : [e.id])))
  const where = tapedPlaceOf(plan)
  const added: Taped[] = []
  for (const entry of request.add) {
    let made: Taped
    try {
      made = entry.raw ?? tapedEntry(entry.words!, where)
    } catch (error) {
      if (error instanceof TapedRefused) refuse(said('edit.taped.refused', { from: entry.from, said: error.sentence }))
      throw error
    }
    if (made.id !== undefined) {
      if (ids.has(made.id)) refuse(said('edit.taped.idTaken', { from: entry.from, id: made.id }))
      ids.add(made.id)
    }
    added.push(made)
  }
  const taped = [...kept, ...added]
  const lines = [
    ...(removed.length === 0 ? [] : [english(removed.length === 1 ? said('edit.taped.removed.one', { list: removed[0]! }) : said('edit.taped.removed.many', { count: removed.length, list: listed(removed) }))]),
    ...added.map((entry, k) => english(said(entry.kind === 'angle' ? 'edit.taped.recordedAngle' : 'edit.taped.recorded', { n: kept.length + k + 1, room: entry.room, what: tapedWhat(entry), length: num(String(entry.length)) }))),
    ...(added.length === 0 ? [] : [english(said('edit.taped.note'))]),
    ...(taped.length === 0 ? [english(said('edit.taped.none'))] : []),
  ]
  return {
    ...emptyPatch(lines),
    plan: { taped: taped.length === 0 ? null : taped },
    extra: { recorded: added.map((entry, k) => ({ ...entry, place: kept.length + k + 1 })), removed },
  }
}
