/**
 * LVL-33: `grid_schedule of=modules`'s answer: the module count and the module schedule by type,
 * each type with its size, count, gross and net area each and in all and its modules by floor;
 * each floor's count and areas; and the totals. The figures are the core's `moduleSchedule`.
 */
import { moduleSchedule, planFloors, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText, csv, csvLengths, csvLengthUnit, lengthText, sqFt } from '../quantities/units'
import type { Answer } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The rule every module figure follows, in Grid's words. */
export const MODULE_RULE = english(said('tool.schedule.modules.rule'))

export function moduleScheduleAnswer(plan: FloorPlan, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker): Answer {
  const schedule = moduleSchedule(plan, floor === undefined ? {} : { floors: [floor] })
  const floorNames = new Map(planFloors(plan).map((f) => [f.id, f.name ?? f.id]))
  const floorName = (id: string): string => floorNames.get(id) ?? id
  const rows = schedule.rows.map((r, i) => ({
    number: i + 1,
    ...r,
    floors: r.floors.map((f) => ({ ...f, floorName: floorName(f.floor) })),
  }))
  const floors = schedule.floors.map((f) => ({ ...f, floorName: floorName(f.floor) }))
  const data = { rows, floors, total: schedule.total, leftOut: schedule.leftOut, rule: MODULE_RULE }
  const area = (m2: number): number => (units.area === 'ft2' ? sqFt(m2) : m2)
  if (asCsv) {
    const unit = csvLengthUnit(units)
    const areaUnit = units.area === 'ft2' ? 'ft2' : 'm2'
    const cells = rows.map((r) => [
      r.number,
      r.type,
      r.name,
      ...csvLengths(units, [r.width, r.length, r.height, r.wallThickness, r.floorThickness, r.ceilingThickness, r.joint]),
      r.count,
      area(r.grossEach),
      area(r.netEach),
      area(r.gross),
      area(r.net),
      r.floors.map((f) => `${f.floorName} ${f.count}`).join('; '),
    ])
    const header = ['number', 'type', 'name', `width ${unit}`, `length ${unit}`, `height ${unit}`, `wall ${unit}`, `floor ${unit}`, `ceiling ${unit}`, `joint ${unit}`, 'count', `gross each ${areaUnit}`, `net each ${areaUnit}`, `gross ${areaUnit}`, `net ${areaUnit}`, 'floors']
    return { text: csv(header, cells), data }
  }
  const length = (metres: number): string => lengthText(metres, units)
  const lines: string[] = []
  if (rows.length === 0) {
    lines.push(s.say(floor === undefined ? 'tool.schedule.modules.none' : 'tool.schedule.modules.none.floor'))
  } else {
    lines.push(s.say('tool.schedule.modules', { count: schedule.total.count, gross: areaText(schedule.total.gross, units), net: areaText(schedule.total.net, units) }))
    for (const r of rows) {
      const joint = r.joint === null ? s.say('tool.schedule.modules.noJoint') : s.say('tool.schedule.modules.joint', { joint: length(r.joint) })
      lines.push(
        s.say('tool.schedule.modules.type', {
          number: r.number,
          name: q(r.name),
          type: q(r.type),
          count: r.count,
          width: length(r.width),
          length: length(r.length),
          height: length(r.height),
          wall: length(r.wallThickness),
          floor: length(r.floorThickness),
          ceiling: length(r.ceilingThickness),
          joint,
          grossEach: areaText(r.grossEach, units),
          netEach: areaText(r.netEach, units),
          gross: areaText(r.gross, units),
          net: areaText(r.net, units),
        })
      )
      lines.push(s.say('tool.schedule.modules.typeFloors', { floors: r.floors.map((f) => s.say('tool.schedule.modules.typeFloor', { floor: q(f.floorName), count: f.count, ids: f.modules.map(q).join(', ') })).join('; ') }))
    }
    if (floors.length > 1) {
      lines.push(s.say('tool.schedule.modules.floors', { floors: floors.map((f) => s.say('tool.schedule.modules.floor', { floor: q(f.floorName), count: f.count, gross: areaText(f.gross, units), net: areaText(f.net, units) })).join('; ') }))
    }
  }
  if (schedule.leftOut.length > 0) lines.push(s.say('tool.schedule.leftOut', { ids: schedule.leftOut.map(q).join(', ') }))
  lines.push(s.text(MODULE_RULE))
  return { text: lines.join('\n'), data }
}
