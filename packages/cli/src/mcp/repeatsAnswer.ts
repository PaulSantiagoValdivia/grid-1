/**
 * CMD-76: the types that repeat as `grid_schedule of=types` and `grid_areas by=type` say them, in
 * the answer's language, from `quantities/repeats.ts`.
 */
import { labelOfUse, type Speaker } from '@ongrid/floorplan/messages'
import type { FloorPlan, RoomUse } from '@ongrid/floorplan/types/floorplan'
import type { Display } from '@ongrid/floorplan/types/units'
import { planRepeats, type RepeatType } from '../quantities/repeats'
import type { Survey } from '../quantities/survey'
import { areaText, csv } from '../quantities/units'
import { listSchema, NULLABLE_STRING, NUMBER, objectSchema, STRING, type Answer } from './toolkit'

/** The most types the text lists; the data holds them all. */
const TYPES_SHOWN = 40
/** The most labels a floor's line names. */
const WHERE_SHOWN = 12

const q = (text: string): string => JSON.stringify(text)

/** The data of `grid_schedule of=types`. */
export const TYPES_SCHEDULE_OUTPUT = objectSchema({
  rows: listSchema(objectSchema({
    name: STRING,
    of: STRING,
    count: NUMBER,
    net: NUMBER,
    total: NUMBER,
    use: NULLABLE_STRING,
    rooms: listSchema(STRING),
    floors: listSchema(objectSchema({ floor: STRING, count: NUMBER, where: listSchema(STRING) }, ['floor', 'count', 'where'])),
  }, ['name', 'of', 'count', 'net', 'total', 'rooms', 'floors'])),
  count: NUMBER,
  leftOut: listSchema(objectSchema({ id: STRING, floor: STRING, why: STRING })),
  fromText: { type: 'boolean' },
  rule: STRING,
}, ['rows', 'count', 'rule'])

interface TypeRow {
  readonly name: string
  readonly of: RepeatType['of']
  readonly count: number
  readonly net: number
  readonly total: number
  readonly use: string | null
  readonly rooms: readonly string[]
  readonly floors: RepeatType['floors']
}

/** The types, on one floor only when one is asked for: its count, its total and its labels there. */
export function typeRows(survey: Survey, stated: FloorPlan, floor: string | undefined): TypeRow[] {
  const r = planRepeats(survey, stated)
  return r.types.flatMap((t) => {
    if (floor === undefined) return [{ name: t.name, of: t.of, count: t.count, net: t.net, total: t.total, use: t.use, rooms: t.rooms, floors: t.floors }]
    const members = t.members.filter((m) => m.floor === floor)
    if (members.length === 0) return []
    return [{ name: t.name, of: t.of, count: members.length, net: t.net, total: members.reduce((sum, m) => sum + m.net, 0), use: t.use, rooms: t.rooms, floors: t.floors.filter((f) => f.floor === floor) }]
  })
}

/** `grid_schedule of=types`: every type with its count per floor, where each one is, and its net. */
export function typesSchedule(survey: Survey, stated: FloorPlan, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker): Answer {
  const r = planRepeats(survey, stated)
  const rows = typeRows(survey, stated, floor)
  const leftOut = floor === undefined ? r.leftOut : r.leftOut.filter((l) => l.floor === floor)
  const data = { rows, count: rows.length, leftOut, fromText: r.fromText, rule: r.rule }
  const floorName = new Map(survey.facts.floors.map((f) => [f.id, f.name] as const))
  if (asCsv) {
    const cells = rows.map((t) => [t.name, t.of, t.count, Number(t.net.toFixed(2)), Number(t.total.toFixed(2)), t.use, t.rooms.join('; '), t.floors.map((f) => `${f.floor}: ${f.count}`).join('; '), t.floors.map((f) => `${f.floor}: ${f.where.join(' ')}`).join('; ')])
    return { text: csv(['type', 'of', 'count', 'net m2 each', 'net m2 in all', 'use', 'holds', 'count per floor', 'where'], cells), data }
  }
  if (rows.length === 0) return { text: [s.say('tool.schedule.types.none'), s.say('tool.schedule.types.rule')].join('\n'), data }
  const wordOfUse = (use: string | null): string => (use === null || s.language === 'en' ? use ?? '' : labelOfUse(s.language, use as RoomUse))
  // A room type is named after its use, in English: said in the answer's language, its letter kept.
  const said = (name: string): string => {
    if (s.language === 'en') return name
    const [first, ...rest] = name.split(' ')
    const word = first === undefined ? '' : wordOfUse(first)
    return word === '' || word === first ? name : [word, ...rest].join(' ')
  }
  const lines = [s.say('tool.schedule.types.heading', { types: rows.length, members: rows.reduce((sum, t) => sum + t.count, 0) })]
  for (const t of rows.slice(0, TYPES_SHOWN)) {
    lines.push(s.say('tool.schedule.types.row', { name: q(t.of === 'room' ? said(t.name) : t.name), of: s.say(`tool.schedule.types.of.${t.of}`), count: t.count, net: areaText(t.net, units), total: areaText(t.total, units) }))
    if (t.rooms.length > 0) lines.push(s.say('tool.schedule.types.rooms', { rooms: t.rooms.map((name) => q(said(name))).join(', ') }))
    for (const f of t.floors) {
      const where = f.where.slice(0, WHERE_SHOWN).join(', ') + (f.where.length > WHERE_SHOWN ? ', …' : '')
      lines.push(s.say('tool.schedule.types.floor', { floor: q(floorName.get(f.floor) ?? f.floor), count: f.count, where }))
    }
  }
  if (rows.length > TYPES_SHOWN) lines.push(s.say('tool.schedule.types.more', { count: rows.length - TYPES_SHOWN }))
  if (leftOut.length > 0) lines.push(s.say('tool.schedule.types.leftOut', { rooms: leftOut.map((l) => q(l.id)).join(', ') }))
  if (!r.fromText && !rows.some((t) => t.of !== 'room')) lines.push(s.say('tool.schedule.types.noText'))
  lines.push(s.say('tool.schedule.types.rule'))
  return { text: lines.join('\n'), data }
}

/** `grid_areas by=type`: the net by type, its lines and its data. */
export function areasByType(survey: Survey, stated: FloorPlan, floor: string | undefined, units: Display, s: Speaker): { lines: string[]; data: { byType: Array<{ name: string; of: string; count: number; net: number; total: number }>; byTypeRule: string } } {
  const rows = typeRows(survey, stated, floor)
  const lines = rows.length === 0 ? [] : [s.say('tool.areas.byType.heading'), ...rows.slice(0, TYPES_SHOWN).map((t) => s.say('tool.areas.byType.row', { name: q(t.name), count: t.count, net: areaText(t.net, units), total: areaText(t.total, units) }))]
  if (rows.length > TYPES_SHOWN) lines.push(s.say('tool.schedule.types.more', { count: rows.length - TYPES_SHOWN }))
  return { lines, data: { byType: rows.map((t) => ({ name: t.name, of: t.of, count: t.count, net: t.net, total: t.total })), byTypeRule: planRepeats(survey, stated).rule } }
}
