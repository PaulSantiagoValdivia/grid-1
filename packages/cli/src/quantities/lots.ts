/**
 * ARE-95: the lots of a community with the figures of the house on each, rolled up per lot and in
 * totals by status and by type, for `grid_lots`, `grid_set_lots` and the query tools.
 *
 * A house is a plan file of the project, named on its lot (`site.lots[].house.plan`) and read by
 * the caller through `readHouse` (the tool server's plan reader, so every path stays inside the
 * project folder). Each plan is read once however many lots it stands on. Of it Grid takes its
 * storeys (its floors at or above its ground floor), its bedrooms and bathrooms (rooms used as
 * one), its net, gross internal and gross external areas as `grid_areas` gives them, and its
 * footprint as `grid_measure what=site` measures it, placed on the lot turned and mirrored as the
 * lot says (`placeHouse`). A house plan that cannot be read is said on its lot, never fatal.
 *
 * Grid checks nothing against a lot: no gap between lots is asked to be filled, and the share of
 * a lot a house covers is a figure, not a limit.
 */
import { footprintFloors, lotOverlaps, placeHouse, planLots, siteMeasures, type PlanLot } from '@ongrid/floorplan/geometry'
import type { FactValue, FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import { planAreas } from './areas'
import { surveyPlan } from './survey'
import type { Display } from '@ongrid/floorplan/types/units'
import { areaText } from './units'
import { percentText } from './site'

/** What Grid takes from one house plan. */
export interface HouseFigures {
  readonly plan: string
  readonly storeys: number
  readonly bedrooms: number
  readonly bathrooms: number
  readonly net: number
  readonly grossInternal: number | null
  readonly grossExternal: number | null
  /** The footprint as `grid_measure what=site` measures it, in the house plan's own metres; null with none. */
  readonly footprint: ReturnType<typeof siteMeasures>['footprint']
}

/** A house plan read, or why it could not be. */
export type HouseRead = { readonly figures: HouseFigures } | { readonly plan: string; readonly why: string }

/** Reads a house plan by its path from the project folder; throws with a sentence when it cannot. */
export type ReadHouse = (path: string) => FloorPlan

/** The figures of one house plan. */
export function houseFigures(path: string, plan: FloorPlan): HouseFigures {
  const survey = surveyPlan(plan)
  const areas = planAreas(survey)
  const uses = survey.plan.rooms.map((room) => room.use)
  return {
    plan: path,
    storeys: footprintFloors(survey.plan).length,
    bedrooms: uses.filter((use) => use === 'bedroom').length,
    bathrooms: uses.filter((use) => use === 'bathroom').length,
    net: areas.net,
    grossInternal: areas.grossInternal,
    grossExternal: areas.grossExternal,
    footprint: siteMeasures(survey.plan).footprint,
  }
}

/** Every house plan the lots name, each read once, by its path. */
export function readHouses(plan: Pick<FloorPlan, 'site'>, readHouse: ReadHouse): Map<string, HouseRead> {
  const out = new Map<string, HouseRead>()
  for (const lot of plan.site?.lots ?? []) {
    const path = lot.house?.plan
    if (path === undefined || out.has(path)) continue
    try {
      out.set(path, { figures: houseFigures(path, readHouse(path)) })
    } catch (error) {
      out.set(path, { plan: path, why: error instanceof Error ? error.message : String(error) })
    }
  }
  return out
}

/** One lot with its house's figures, as the data of an answer gives it. */
export interface LotFigures {
  readonly id: string
  readonly label: string | null
  readonly status: string | null
  readonly type: string | null
  readonly view: string | null
  readonly area: number
  readonly perimeter: number
  readonly middle: readonly [number, number]
  readonly crosses: boolean
  readonly properties: Readonly<Record<string, FactValue>>
  readonly house: LotHouseFigures | null
}

/** The house on a lot: where it stands and its figures, or why it could not be read. */
export type LotHouseFigures =
  | {
      readonly plan: string
      readonly at: readonly [number, number]
      readonly turn: number
      readonly mirror: boolean
      readonly storeys: number
      readonly bedrooms: number
      readonly bathrooms: number
      readonly net: number
      readonly grossInternal: number | null
      readonly grossExternal: number | null
      /** Null when the house plan has no footprint. */
      readonly footprint: number | null
      readonly coverage: number | null
      readonly outside: number
    }
  | { readonly plan: string; readonly why: string }

/** A group of lots by one of their words: its value (null for none stated), how many and their area. */
export interface LotGroup {
  readonly value: string | null
  readonly lots: number
  readonly area: number
  readonly houses: number
}

export interface LotsFigures {
  readonly lots: readonly LotFigures[]
  readonly area: number
  readonly byStatus: readonly LotGroup[]
  readonly byType: readonly LotGroup[]
  readonly houses: { readonly count: number; readonly bedrooms: number; readonly bathrooms: number; readonly net: number; readonly grossInternal: number; readonly grossExternal: number }
  readonly overlaps: readonly { readonly a: string; readonly b: string; readonly area: number }[]
  /** The placed footprints, for the site picture: by lot id. */
  readonly placed: ReadonlyMap<string, NonNullable<ReturnType<typeof placeHouse>>>
}

const round = (v: number): number => Math.round(v * 100) / 100

/** One lot with its house's figures. */
function lotFigures(lot: PlanLot, properties: Readonly<Record<string, FactValue>>, houses: ReadonlyMap<string, HouseRead>, placed: Map<string, NonNullable<ReturnType<typeof placeHouse>>>): LotFigures {
  let house: LotHouseFigures | null = null
  if (lot.house !== null) {
    const read = houses.get(lot.house.plan)
    if (read === undefined || !('figures' in read)) house = { plan: lot.house.plan, why: read === undefined ? '' : read.why }
    else {
      const f = read.figures
      const at = f.footprint === null ? null : placeHouse(lot, f.footprint.pieces)
      if (at !== null) placed.set(lot.id, at)
      house = {
        plan: f.plan,
        at: at?.at ?? lot.house.at ?? lot.middle,
        turn: lot.house.turn ?? 0,
        mirror: lot.house.mirror === true,
        storeys: f.storeys,
        bedrooms: f.bedrooms,
        bathrooms: f.bathrooms,
        net: round(f.net),
        grossInternal: f.grossInternal === null ? null : round(f.grossInternal),
        grossExternal: f.grossExternal === null ? null : round(f.grossExternal),
        footprint: at === null ? null : round(at.area),
        coverage: at?.coverage ?? null,
        outside: at === null ? 0 : round(at.outside),
      }
    }
  }
  return { id: lot.id, label: lot.label, status: lot.status, type: lot.type, view: lot.view, area: round(lot.area), perimeter: round(lot.perimeter), middle: [round(lot.middle[0]), round(lot.middle[1])], crosses: lot.crosses, properties, house }
}

/** Lots grouped by one of their words, in the order each is first met, none stated last. */
function groupBy(lots: readonly LotFigures[], word: (lot: LotFigures) => string | null): LotGroup[] {
  const groups = new Map<string | null, { lots: number; area: number; houses: number }>()
  for (const lot of lots) {
    const key = word(lot)
    const g = groups.get(key) ?? { lots: 0, area: 0, houses: 0 }
    groups.set(key, { lots: g.lots + 1, area: g.area + lot.area, houses: g.houses + (lot.house !== null && !('why' in lot.house) ? 1 : 0) })
  }
  return [...groups].sort(([a], [b]) => (a === null ? 1 : 0) - (b === null ? 1 : 0)).map(([value, g]) => ({ value, lots: g.lots, area: round(g.area), houses: g.houses }))
}

/** Every lot of the site with its house's figures, rolled up. */
export function lotsFigures(plan: Pick<FloorPlan, 'site'>, houses: ReadonlyMap<string, HouseRead>): LotsFigures {
  const measured = planLots(plan)
  const stated = plan.site?.lots ?? []
  const placed = new Map<string, NonNullable<ReturnType<typeof placeHouse>>>()
  const lots = measured.map((lot, i) => lotFigures(lot, stated[i]?.properties ?? {}, houses, placed))
  const built = lots.flatMap((lot) => (lot.house === null || 'why' in lot.house ? [] : [lot.house]))
  const sum = (values: readonly (number | null)[]): number => round(values.reduce<number>((s, v) => s + (v ?? 0), 0))
  return {
    lots,
    area: sum(lots.map((lot) => lot.area)),
    byStatus: groupBy(lots, (lot) => lot.status),
    byType: groupBy(lots, (lot) => lot.type),
    houses: {
      count: built.length,
      bedrooms: sum(built.map((h) => h.bedrooms)),
      bathrooms: sum(built.map((h) => h.bathrooms)),
      net: sum(built.map((h) => h.net)),
      grossInternal: sum(built.map((h) => h.grossInternal)),
      grossExternal: sum(built.map((h) => h.grossExternal)),
    },
    overlaps: lotOverlaps(measured).map((o) => ({ ...o, area: round(o.area) })),
    placed,
  }
}

/** The lots' answer: a line per lot, the totals, and the data. */
export function lotsAnswer(figures: LotsFigures, display: Display): { lines: string[]; data: Record<string, unknown> } {
  const A = (v: number): string => areaText(v, display)
  const lines: string[] = []
  if (figures.lots.length === 0) {
    lines.push(english(said('lots.none')))
    return { lines, data: { lots: [], area: 0, byStatus: [], byType: [], houses: figures.houses, overlaps: [] } }
  }
  lines.push(english(said(figures.lots.length === 1 ? 'lots.heading.one' : 'lots.heading.many', { count: figures.lots.length, area: A(figures.area) })))
  for (const lot of figures.lots) lines.push(`  ${english(lotLine(lot, A))}`)
  const groups = (list: readonly LotGroup[], key: 'lots.byStatus' | 'lots.byType'): void => {
    if (list.every((g) => g.value === null)) return
    lines.push(english(said(key, { groups: joined(list.map((g) => said('lots.group', { value: g.value === null ? said('lots.group.none') : name(g.value), count: g.lots, area: A(g.area) })), 'join.semicolon') })))
  }
  groups(figures.byStatus, 'lots.byStatus')
  groups(figures.byType, 'lots.byType')
  const h = figures.houses
  if (h.count > 0) lines.push(english(said('lots.houses', { count: h.count, bedrooms: h.bedrooms, bathrooms: h.bathrooms, net: A(h.net), gross: A(h.grossInternal) })))
  for (const o of figures.overlaps) lines.push(english(said('lots.overlap', { a: name(o.a), b: name(o.b), area: A(o.area) })))
  return {
    lines,
    data: {
      lots: figures.lots.map((lot) => ({ ...lot, ...(Object.keys(lot.properties).length === 0 ? { properties: undefined } : {}) })),
      area: figures.area,
      byStatus: figures.byStatus,
      byType: figures.byType,
      houses: figures.houses,
      overlaps: figures.overlaps,
    },
  }
}

/** One lot's line: its id, area and words, and its house's figures or why it could not be read. */
function lotLine(lot: LotFigures, A: (v: number) => string): Said {
  const words = [
    ...(lot.label === null ? [] : [name(lot.label)]),
    ...(lot.status === null ? [] : [said('lots.fact.status', { status: name(lot.status) })]),
    ...(lot.type === null ? [] : [said('lots.fact.type', { type: name(lot.type) })]),
    ...(lot.view === null ? [] : [said('lots.fact.view', { view: name(lot.view) })]),
  ]
  const head = lot.crosses ? said('lots.line.crosses', { lot: name(lot.id) }) : said('lots.line', { lot: name(lot.id), area: A(lot.area) })
  const facts = words.length === 0 ? head : said('lots.line.words', { line: head, words: joined(words, 'join.comma') })
  if (lot.house === null) return facts
  if ('why' in lot.house) return said('lots.line.house', { line: facts, house: said('lots.house.unread', { plan: name(lot.house.plan), why: lot.house.why }) })
  const h = lot.house
  const placed = [
    ...(h.turn === 0 ? [] : [said('lots.house.turned', { turn: h.turn })]),
    ...(h.mirror ? [said('lots.house.mirrored')] : []),
  ]
  const figures = said('lots.house', {
    plan: name(h.plan),
    placed: placed.length === 0 ? '' : said('lots.house.placed', { how: joined(placed, 'join.and') }),
    storeys: said(h.storeys === 1 ? 'lots.storeys.one' : 'lots.storeys.many', { n: h.storeys }),
    bedrooms: said(h.bedrooms === 1 ? 'lots.bedrooms.one' : 'lots.bedrooms.many', { n: h.bedrooms }),
    net: A(h.net),
    gross: h.grossInternal === null ? said('lots.house.noGross') : A(h.grossInternal),
    footprint: h.footprint === null || h.coverage === null ? said('lots.house.noFootprint') : said('lots.house.footprint', { area: A(h.footprint), share: percentText(h.coverage) }),
    past: h.outside > 0 ? said('lots.house.past', { area: A(h.outside) }) : '',
  })
  return said('lots.line.house', { line: facts, house: figures })
}
