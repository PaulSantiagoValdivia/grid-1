/**
 * ARE-120: what `grid_areas by=kind` or `by=zone` adds: the net and gross areas per kind of building
 * or zone, with the shared core and plant apart and the rule it is shared by, as data and as lines.
 * The figures are `quantities/areasBy.ts`'s; the words the message files'.
 */
import { ENGLISH_SPEAKER, labelOfUse, name, type Speaker } from '@ongrid/floorplan/messages'
import type { FloorPlan, RoomUse } from '@ongrid/floorplan/types/floorplan'
import type { Display } from '@ongrid/floorplan/types/units'
import type { PlanAreas } from '../quantities/areas'
import { AREAS_BY, areasBy, type AreasBy, type AreasByFigures, type GroupFigures } from '../quantities/areasBy'
import { CORE_USES } from '../quantities/lettable'
import { areaText } from '../quantities/units'
import type { ArgSpec } from './toolkit'

export const AREAS_BY_ARG: ArgSpec = {
  type: 'string',
  enum: AREAS_BY,
  description:
    'Group the areas by kind of building (kind: each floor\'s stated kind, such as shop, hotel or flats, else the plan\'s) or by zone (zone: each room\'s zone fact, else its floor\'s). '
    + 'Each group gets its net by use, gross internal and gross external area, and the same with its share of the shared core and plant (stair, lift and plant rooms), listed apart; the answer states the share rule. Left out, no grouping.',
  examples: ['kind', 'zone'],
}

/** The data `grid_areas` gives under `grouped`, with the rule in the answer's language. */
export type AreasByData = AreasByFigures & { readonly rule: string }

/** The rule the core and the gross areas are shared by, in the speaker's language. */
export function areasByRule(s: Speaker = ENGLISH_SPEAKER): string {
  return s.say('areasBy.rule', { uses: CORE_USES.join(', ') })
}

export function areasByAnswer(plan: FloorPlan, areas: Pick<PlanAreas, 'floors'>, by: AreasBy, s: Speaker = ENGLISH_SPEAKER): AreasByData {
  return { ...areasBy(plan, areas, by), rule: areasByRule(s) }
}

/** The lines of the grouping: a heading, a line per group, the core and the rule. */
export function areasByLines(data: AreasByData, gross: readonly ('grossInternal' | 'grossExternal')[], units: Display, s: Speaker = ENGLISH_SPEAKER): string[] {
  const area = (value: number | null): string => (value === null ? s.say('tool.areas.notKnown') : areaText(value, units))
  const grossText = (figures: GroupFigures): string => gross.map((m) => s.say(m === 'grossInternal' ? 'tool.areas.grossInternal.figure' : 'tool.areas.grossExternal.figure', { area: area(figures[m]) })).join(s.say('join.comma'))
  const word = (use: string): string => (s.language === 'en' || use === 'not said' ? use : labelOfUse(s.language, use as RoomUse))
  const uses = (byUse: Readonly<Record<string, number>>): string => Object.entries(byUse).map(([use, value]) => `${word(use)} ${areaText(value, units)}`).join(s.say('join.comma'))
  const floors = (list: readonly string[]): string => (list.length === 1 ? s.say('areasBy.floors.one') : s.say('areasBy.floors', { count: list.length }))
  const lines = [s.say(data.by === 'kind' ? 'areasBy.heading.kind' : 'areasBy.heading.zone')]
  for (const g of data.groups) {
    // A zone is the person's own word, quoted; a kind is Grid's.
    const group = g.group === null ? s.say(data.by === 'kind' ? 'areasBy.none.kind' : 'areasBy.none.zone') : data.by === 'zone' ? name(g.group) : g.group
    lines.push(`  ${s.say('areasBy.group', { group, floors: floors(g.floors), net: areaText(g.net, units), uses: uses(g.byUse), gross: grossText(g), withNet: areaText(g.withCore.net, units), withGross: grossText(g.withCore) })}`)
  }
  if (data.core.net > 0) lines.push(`  ${s.say('areasBy.core', { floors: floors(data.core.floors), net: areaText(data.core.net, units), uses: uses(data.core.byUse), gross: grossText(data.core) })}`)
  lines.push(data.rule)
  return lines
}
