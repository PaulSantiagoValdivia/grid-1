/**
 * Where a value came from, set and taken off (WRT-107, `grid_mark_source`): a patch of the plan's
 * own `marks` (C8), as every change is. Each request names a part by its kind and id, the values it
 * is about (none for the whole part) and where they came from, from the call's own arguments or as
 * rooms text's mark lines (`markOfLine` in `rooms/marks.ts`), so a call and a `mark` line mark the
 * same thing.
 *
 * A new mark replaces the plan's mark on the same value (or the whole part); `none` takes them off,
 * each value named, or every mark on the part when none is. A part the plan does not have refuses
 * the whole call, with nothing written. Nothing is drawn or placed from a mark: the working look
 * draws what is assumed dashed, and the check lists it to confirm.
 */
import { english, num, said, type Said } from '@ongrid/floorplan/messages'
import { markedIds, markRecords, type MarkWords } from '@ongrid/floorplan/rooms'
import { likelyMeant } from '@ongrid/floorplan/types/nearest'
import type { Mark, MarkedPart } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

/** One part's mark asked for: its kind (null to find it by its id), its id, and the mark, or null to take its marks off. */
export interface MarkAsked {
  readonly part: MarkedPart | null
  readonly id: string
  /** Where its values came from; null takes the marks named off. */
  readonly mark: MarkWords | null
  /** With `mark` null: the values whose marks are taken off; none for every mark on the part. */
  readonly values?: readonly string[]
  /** Where it came from, to lead a refusal (`lines[2]`, `parts[0]`). */
  readonly from: string
}

const refuse = (sentence: Said): never => {
  throw new EditRefused(english(sentence))
}

const sameValue = (a: Mark, part: MarkedPart, id: string, value: string | undefined): boolean => a.part === part && a.id === id && a.value === value

/** The plan's marks with each asked for set or taken off, a line for each. */
export function markSources(survey: Survey, asked: readonly MarkAsked[]): Patch {
  const plan = survey.plan
  if (asked.length === 0) refuse(said('edit.mark.nothing'))
  const ids = markedIds(plan)
  let marks: Mark[] = [...(plan.marks ?? [])]
  const lines: string[] = []
  const set: Mark[] = []
  for (const one of asked) {
    const kinds = one.part !== null ? [one.part] : (Object.keys(ids) as MarkedPart[]).filter((kind) => ids[kind].has(one.id))
    if (kinds.length > 1) refuse(said('edit.mark.which', { from: one.from, id: one.id, kinds: kinds.join(', ') }))
    const part = kinds[0]
    if (part === undefined || !ids[part].has(one.id)) {
      const pool = part === undefined ? Object.values(ids).flatMap((s) => [...s]) : [...ids[part]]
      const meant = likelyMeant(one.id, pool)
      refuse(said('edit.mark.unknown', { from: one.from, part: part ?? 'part', id: one.id, nearest: meant === null ? '' : said('edit.mark.nearest', { nearest: meant }) }))
    }
    const kind = part!
    if (one.mark === null) {
      const values = one.values ?? []
      const before = marks.length
      marks = marks.filter((m) => !(m.part === kind && m.id === one.id && (values.length === 0 || (m.value !== undefined && values.includes(m.value)))))
      lines.push(english(said('edit.mark.cleared', { part: kind, id: one.id, count: before - marks.length })))
      continue
    }
    let records: Mark[]
    try {
      records = markRecords(kind, one.id, one.mark)
    } catch (error) {
      if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) return refuse(said('edit.mark.refused', { from: one.from, said: error.message }))
      throw error
    }
    for (const record of records) {
      marks = marks.filter((m) => !sameValue(m, kind, one.id, record.value))
      marks.push(record)
      set.push(record)
      const within = record.tolerance === undefined ? '' : said('edit.mark.within', { within: num(String(record.tolerance)) })
      lines.push(english(said(record.value === undefined ? 'edit.mark.whole' : 'edit.mark.value', { part: kind, id: one.id, value: record.value ?? '', source: record.source, within })))
    }
  }
  if (set.some((m) => m.source === 'assumed')) lines.push(english(said('edit.mark.assumedNote')))
  return {
    ...emptyPatch(lines),
    plan: { marks: marks.length === 0 ? null : marks },
    extra: { marked: set, count: marks.length },
  }
}
