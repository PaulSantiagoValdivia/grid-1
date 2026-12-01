/**
 * ARE-116: the area table people quote in Germany, Austria and Switzerland, made from `planAreas`'
 * own floor figures and nothing measured again, with the names the place's document gives its
 * rows (`MEASURING_DOCUMENTS` in `packages/rules`, named only, its text not read).
 *
 * Per floor and in all:
 * - gross: the floor's gross external area, to the outside face of the walls;
 * - net room floor: the net, the stair and lift rooms counted with the one below (`overStairs`,
 *   so a stair counts on each floor it is drawn on) and the floor no room claims;
 * - construction: gross less net room floor, so the walls and the floor the columns cover;
 * - the net room floor by use group: usable, technical, circulation, and the floor whose use is
 *   not said (rooms with no use, floor no room claims) apart, so the parts add up to it.
 *
 * A floor whose gross is not known has no construction figure; a massing floor, an outline with no
 * rooms yet, has neither a net room floor nor a construction figure. A place outside the list gets
 * no table.
 */
import { MEASURING_DOCUMENTS, type MeasuringDocument } from '@ongrid/rules'
import { outsideFaceFirstPlace, type OutsideFaceFirstPlace } from '@ongrid/floorplan/geometry'
import { joined, name, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { FloorAreas, PlanAreas } from './areas'
import { areaText } from './units'

export type UseGroup = 'usable' | 'technical' | 'circulation'

/** The uses of the technical and circulation groups; every other use stated is usable. */
export const GROUP_USES: Readonly<Record<Exclude<UseGroup, 'usable'>, readonly string[]>> = {
  technical: ['plant', 'comms'],
  circulation: ['corridor', 'stair', 'lift'],
}

/** `byUse`'s key for floor whose room states no use. */
const NOT_SAID = 'not said'

/** A room use's group, or null when no use is stated. */
export function groupOfUse(use: string | null | undefined): UseGroup | null {
  if (use === null || use === undefined || use === NOT_SAID) return null
  if (GROUP_USES.technical.includes(use)) return 'technical'
  if (GROUP_USES.circulation.includes(use)) return 'circulation'
  return 'usable'
}

/** One row of the table: a floor's, or all of them. Null where not known. */
export interface TableRow {
  readonly gross: number | null
  readonly construction: number | null
  readonly net: number | null
  readonly usable: number
  readonly technical: number
  readonly circulation: number
  readonly notSaid: number
}

export interface UseGroupTable {
  readonly country: OutsideFaceFirstPlace
  readonly document: MeasuringDocument
  readonly floors: readonly (TableRow & { readonly floor: string })[]
  readonly total: TableRow
  /** The floor of stair and lift rooms over the one below: in this table's net, in no net figure of Grid's. */
  readonly overStairs: number
}

const HEADINGS = { DE: 'areaTable.heading.DE', AT: 'areaTable.heading.AT', CH: 'areaTable.heading.CH' } as const satisfies Record<OutsideFaceFirstPlace, string>

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

function floorRow(f: FloorAreas): TableRow {
  // A massing floor's unclaimed floor is its outline: no room floor yet, so in no part.
  const parts = { usable: 0, technical: 0, circulation: f.overStairs, notSaid: f.massing ? 0 : f.unclaimed }
  for (const [use, area] of Object.entries(f.byUse)) {
    const group = groupOfUse(use)
    if (group === null) parts.notSaid += area
    else parts[group] += area
  }
  const net = f.massing ? null : f.net + f.overStairs + f.unclaimed
  const construction = f.grossExternal === null || net === null ? null : Math.max(0, f.grossExternal - net)
  return { gross: f.grossExternal, construction, net, ...parts }
}

/** The table, for a plan built in Germany, Austria or Switzerland; else null. */
export function areaTableOf(areas: PlanAreas): UseGroupTable | null {
  const country = outsideFaceFirstPlace(areas.reader.country)
  if (country === null) return null
  const floors = areas.floors.map((f) => ({ floor: f.floor, ...floorRow(f) }))
  const add = (pick: (row: TableRow) => number | null): number | null => (floors.some((row) => pick(row) === null) ? null : sum(floors.map((row) => pick(row)!)))
  const total: TableRow = {
    gross: add((row) => row.gross),
    construction: add((row) => row.construction),
    net: add((row) => row.net),
    usable: sum(floors.map((row) => row.usable)),
    technical: sum(floors.map((row) => row.technical)),
    circulation: sum(floors.map((row) => row.circulation)),
    notSaid: sum(floors.map((row) => row.notSaid)),
  }
  return { country, document: MEASURING_DOCUMENTS[country], floors, total, overStairs: sum(areas.floors.map((f) => f.overStairs)) }
}

/** The table's lines for grid_areas, in the speaker's language: one per floor when there are several, then all of them. */
export function areaTableLines(table: UseGroupTable, units: Display, s: Speaker): string[] {
  const names = table.document.names
  const A = (v: number | null): string => (v === null ? s.say('areaTable.notKnown') : areaText(v, units))
  const line = (where: string, row: TableRow): string => {
    const parts = [said('areaTable.figure', { name: names.usable, area: A(row.usable) }), said('areaTable.figure', { name: names.technical, area: A(row.technical) }), said('areaTable.figure', { name: names.circulation, area: A(row.circulation) })]
    if (row.notSaid > 0) parts.push(said('areaTable.notSaid', { area: A(row.notSaid) }))
    return `  ${s.say('areaTable.line', {
      where,
      gross: said('areaTable.figure', { name: names.gross, area: A(row.gross) }),
      construction: said('areaTable.figure', { name: names.construction, area: A(row.construction) }),
      net: said('areaTable.figure', { name: names.net, area: A(row.net) }),
      parts: joined(parts, 'join.comma'),
    })}`
  }
  const lines = [s.say(HEADINGS[table.country], { document: table.document.document, edition: table.document.edition })]
  if (table.floors.length > 1) for (const row of table.floors) lines.push(line(s.value(name(row.floor)), row))
  lines.push(line(s.say('areaTable.all'), table.total))
  lines.push(s.say('areaTable.rows', { ...names }))
  lines.push(s.say('areaTable.uses', { technical: GROUP_USES.technical.join(', '), circulation: GROUP_USES.circulation.join(', '), net: names.net }))
  if (table.overStairs > 0) lines.push(s.say('areaTable.stairs', { net: names.net, area: A(table.overStairs) }))
  lines.push(s.say('areaTable.rule'))
  return lines
}

/** The table as data, rounded to the millimetre's square, with the document's record. */
export function areaTableData(table: UseGroupTable): Record<string, unknown> {
  const r = (v: number | null): number | null => (v === null ? null : Math.round(Number((v * 1e6).toPrecision(12))) / 1e6 + 0)
  const row = (t: TableRow): Record<string, number | null> => ({ gross: r(t.gross), construction: r(t.construction), net: r(t.net), usable: r(t.usable), technical: r(t.technical), circulation: r(t.circulation), notSaid: r(t.notSaid) })
  const { document, edition, publisher, names, read, status } = table.document
  return {
    country: table.country,
    document: { document, edition, publisher, read, status },
    names,
    uses: { technical: GROUP_USES.technical, circulation: GROUP_USES.circulation },
    floors: table.floors.map((f) => ({ floor: f.floor, ...row(f) })),
    total: row(table.total),
    overStairs: r(table.overStairs),
  }
}
