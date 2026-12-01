/**
 * ARE-95: the lots of a community written, changed and taken out (`grid_set_lots`): many in one
 * change, each lot by its own entry or a row of equal lots set out along a line. A lot whose id
 * the site already holds takes the fields given and keeps the rest; `clear` takes fields out.
 * The change is a patch of the plan's own `site`, refused with nothing written when a lot it would
 * leave could not be read (`SiteSchema`), naming the lot. Lots are never rooms: no wall, room or
 * floor is added, and no ground between lots is asked to be filled.
 */
import { LotSchema, SiteSchema, type FactValue, type FloorPlan, type Lot } from '@ongrid/floorplan/types/floorplan'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

type Pair = [number, number]

/** The fields of a lot `clear` takes out. */
export const LOT_FIELDS = ['label', 'status', 'type', 'view', 'facts', 'house'] as const
export type LotField = (typeof LOT_FIELDS)[number]

/** What one lot's entry gives; every field but its id may be left out of a lot the site holds. */
export interface LotEntry {
  readonly id: string
  readonly points?: readonly Pair[]
  readonly label?: string
  readonly status?: string
  readonly type?: string
  readonly view?: string
  readonly facts?: Readonly<Record<string, FactValue>>
  readonly house?: string
  readonly at?: Pair
  readonly turn?: number
  readonly mirror?: boolean
  readonly clear?: readonly LotField[]
}

/**
 * A row of equal lots: `count` lots `width` wide side by side along a line from `at` that runs
 * `along` degrees counter-clockwise from +x, each `depth` deep to the `side` of the line. Their
 * ids are `prefix` and a number from `start`. The words, facts and house given go on every lot.
 */
export interface LotRow extends Omit<LotEntry, 'id' | 'points' | 'clear' | 'label'> {
  readonly prefix: string
  readonly start: number
  readonly count: number
  readonly width: number
  readonly depth: number
  readonly at: Pair
  readonly along: number
  readonly side: 'left' | 'right'
}

export interface LotsRequest {
  readonly lots?: readonly LotEntry[]
  readonly rows?: readonly LotRow[]
  readonly remove?: readonly string[]
}

const round = (v: number): number => Math.round(v * 1e6) / 1e6

/** The lots of one row, as entries. */
export function rowEntries(row: LotRow): LotEntry[] {
  const a = (row.along * Math.PI) / 180
  const u: Pair = [Math.cos(a), Math.sin(a)]
  const v: Pair = row.side === 'left' ? [-u[1], u[0]] : [u[1], -u[0]]
  const at = (s: number, d: number): Pair => [round(row.at[0] + u[0] * s + v[0] * d), round(row.at[1] + u[1] * s + v[1] * d)]
  // A house plan's front is down its drawing (-y): turned so it faces the row's line unless told.
  const turn = row.house === undefined ? row.turn : row.turn ?? ((row.along + (row.side === 'left' ? 0 : 180)) % 360)
  const shared: Omit<LotEntry, 'id'> = {
    ...(row.status === undefined ? {} : { status: row.status }),
    ...(row.type === undefined ? {} : { type: row.type }),
    ...(row.view === undefined ? {} : { view: row.view }),
    ...(row.facts === undefined ? {} : { facts: row.facts }),
    ...(row.house === undefined ? {} : { house: row.house }),
    ...(row.mirror === undefined ? {} : { mirror: row.mirror }),
  }
  const { width, depth } = row
  return Array.from({ length: row.count }, (_, k) => {
    const s = k * width
    const points = row.side === 'left' ? [at(s, 0), at(s + width, 0), at(s + width, depth), at(s, depth)] : [at(s, 0), at(s, depth), at(s + width, depth), at(s + width, 0)]
    return { ...shared, ...(turn === undefined ? {} : { turn }), id: `${row.prefix}${row.start + k}`, points }
  })
}

/** A lot with an entry's fields set on it: a new one, or the one the site holds. */
function lotWith(old: Lot | undefined, entry: LotEntry): Record<string, unknown> {
  const lot: Record<string, unknown> = { ...(old ?? {}), id: entry.id }
  if (entry.points !== undefined) lot['points'] = entry.points
  for (const field of ['label', 'status', 'type', 'view'] as const) if (entry[field] !== undefined) lot[field] = entry[field]
  if (entry.facts !== undefined) lot['properties'] = { ...(old?.properties ?? {}), ...entry.facts }
  const houseGiven = entry.house !== undefined || entry.at !== undefined || entry.turn !== undefined || entry.mirror !== undefined
  if (houseGiven) {
    const plan = entry.house ?? old?.house?.plan
    if (plan === undefined) throw new EditRefused(`Lot ${entry.id} has no house: give house, the house plan's file, before where it stands, its turn or its mirror.`)
    const kept = entry.house === undefined || entry.house === old?.house?.plan ? old?.house ?? {} : {}
    lot['house'] = {
      ...kept,
      plan,
      ...(entry.at === undefined ? {} : { at: entry.at }),
      ...(entry.turn === undefined ? {} : { turn: entry.turn }),
      ...(entry.mirror === undefined ? {} : { mirror: entry.mirror }),
    }
  }
  for (const field of entry.clear ?? []) delete lot[field === 'facts' ? 'properties' : field]
  if (lot['points'] === undefined) throw new EditRefused(`Lot ${entry.id} is new: give its points, three or more corners in order round it.`)
  return lot
}

/** The lots written, changed and taken out, as one patch of the site. */
export function setLots(stated: FloorPlan, request: LotsRequest): Patch {
  const before = stated.site?.lots ?? []
  const lots = new Map<string, Record<string, unknown>>(before.map((lot) => [lot.id, { ...lot }]))
  const added: string[] = []
  const changed: string[] = []
  const removed: string[] = []
  for (const id of request.remove ?? []) {
    if (!lots.has(id)) throw new EditRefused(`The site has no lot ${id} to take out.${before.length === 0 ? ' It has no lots.' : ''}`)
    lots.delete(id)
    removed.push(id)
  }
  const entries = [...(request.rows ?? []).flatMap(rowEntries), ...(request.lots ?? [])]
  const seen = new Set<string>()
  for (const entry of entries) {
    if (seen.has(entry.id)) throw new EditRefused(`Lot ${entry.id} is given twice in one call: give each lot once.`)
    seen.add(entry.id)
    const old = lots.get(entry.id) as Lot | undefined
    const lot = lotWith(old, entry)
    const read = LotSchema.safeParse(lot)
    if (!read.success) {
      const issue = read.error.issues[0]!
      throw new EditRefused(`Lot ${entry.id} can't be written: its ${issue.path.join(' ') || 'entry'} ${issue.message}.`)
    }
    ;(old === undefined ? added : changed).push(entry.id)
    lots.set(entry.id, lot)
  }
  const site: Record<string, unknown> = { ...(stated.site ?? {}) }
  if (lots.size === 0) delete site['lots']
  else site['lots'] = [...lots.values()]
  const checked = SiteSchema.safeParse(site)
  if (!checked.success) {
    const issue = checked.error.issues[0]!
    const at = issue.path[0] === 'lots' && typeof issue.path[1] === 'number' ? `Lot ${String((site['lots'] as Record<string, unknown>[])[issue.path[1]]?.['id'])}` : `The site's ${issue.path.join(' ')}`
    throw new EditRefused(`${at} can't be written: ${issue.message}.`)
  }
  const said = [
    ...(added.length === 0 ? [] : [`Added ${added.length === 1 ? 'the lot' : `${added.length} lots:`} ${idList(added)}.`]),
    ...(changed.length === 0 ? [] : [`Changed ${changed.length === 1 ? 'the lot' : `${changed.length} lots:`} ${idList(changed)}.`]),
    ...(removed.length === 0 ? [] : [`Took ${removed.length === 1 ? 'the lot' : `${removed.length} lots`} ${idList(removed)} off the site.`]),
  ]
  if (said.length === 0) throw new EditRefused('Give lots, rows or remove: the lots to write, a row of them, or the ids to take out.')
  return { ...emptyPatch(said), plan: { site: Object.keys(site).length === 0 ? null : site }, extra: { added, changed, removed } }
}

/** Ids for a line: the first twenty, and how many more. */
function idList(ids: readonly string[]): string {
  return `${ids.slice(0, 20).join(', ')}${ids.length > 20 ? ` and ${ids.length - 20} more` : ''}`
}
