/**
 * ARE-120: the cover's table of a building of mixed use: the net per kind of building, when the
 * floors state more than one kind, else per zone, when rooms or floors state more than one zone,
 * each with its gross internal area and its net with its share of the core; then the shared core
 * and plant, and the rule they are shared by. The figures are `grid_areas by`'s (`areasBy`).
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { PlanAreas } from '../quantities/areas'
import { areasBy, statedGroups, type AreasBy } from '../quantities/areasBy'
import { CORE_USES } from '../quantities/lettable'
import type { SheetTable, SheetUnits, Words } from './pages'

/** What the cover groups by: kind when the floors state two or more, else zone when two or more are stated, else nothing. */
export function coverGroupsBy(plan: FloorPlan, areas: Pick<PlanAreas, 'floors'>): AreasBy | null {
  if (statedGroups(plan, areas, 'kind').length > 1) return 'kind'
  if (statedGroups(plan, areas, 'zone').length > 1) return 'zone'
  return null
}

export function coverGroupsTable(plan: FloorPlan, areas: Pick<PlanAreas, 'floors'>, units: SheetUnits, w: Words): SheetTable | null {
  const by = coverGroupsBy(plan, areas)
  if (by === null) return null
  const data = areasBy(plan, areas, by)
  const nets = [...data.groups.map((g) => g.net), data.core.net]
  const shown = units.sum(nets, nets.reduce((a, b) => a + b, 0))
  const area = (value: number | null): string => (value === null ? w.say('sheet.notKnown') : `${units.area(value)} ${units.areaUnit}`)
  const rows = data.groups.map((g, i) => ({
    name: g.group ?? w.say(by === 'kind' ? 'areasBy.none.kind' : 'areasBy.none.zone'),
    detail: w.say('sheet.byGroup.detail', { gross: area(g.grossInternal), withNet: area(g.withCore.net) }),
    area: shown.parts[i]!,
  }))
  if (data.core.net > 0) rows.push({ name: w.say('sheet.byGroup.core'), detail: w.say('tool.areas.grossInternal.figure', { area: area(data.core.grossInternal) }), area: shown.parts[data.groups.length]! })
  return {
    heading: w.say(by === 'kind' ? 'sheet.byGroup.heading.kind' : 'sheet.byGroup.heading.zone', { unit: units.areaUnit }),
    rows,
    total: { name: w.say('sheet.netArea'), detail: null, area: shown.total },
    note: w.say('areasBy.rule', { uses: CORE_USES.join(w.say('join.comma')) }),
  }
}
