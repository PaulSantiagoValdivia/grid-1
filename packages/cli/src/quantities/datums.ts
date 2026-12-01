/**
 * The site's named datums in words and as data (ARE-91): each datum, the levels in the person's
 * own reference when the plan states one, every floor's finished floor against each datum, and
 * the floors below the highest flood level the person gave. The figures are the core's
 * (`geometry/datums.ts`); this only words them, in the plan's own units.
 */
import { datumReference, floodDatum, floorsAgainstDatums, floorsBelowFlood, levelText, planDatums, tolerance, type FloorPlan, type PlanDatum } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { lengthText } from './units'

const settle = (value: number): number => Math.round(Number((value * 1000).toPrecision(12))) / 1000 + 0

/** A level as the person reads it: signed, in the display's unit, with the unit named in metric units. */
export function levelWords(level: number, display: Display): string {
  const text = levelText(level, display)
  return display.length === 'ft-in' ? text : `${text} ${display.length}`
}

/** A datum's kind in words. */
export function datumKindSaid(datum: Pick<PlanDatum, 'kind'>): Said {
  return said(`datums.kind.${datum.kind}`)
}

/** How far a level stands from a datum: above, below or at it. */
export function againstSaid(above: number, datum: string, display: Display): Said {
  const by = lengthText(Math.abs(above), display)
  if (Math.abs(above) <= tolerance('datumLevel')) return said('datums.against.at', { datum: name(datum) })
  return said(above > 0 ? 'datums.against.above' : 'datums.against.below', { by, datum: name(datum) })
}

export interface DatumAnswer {
  readonly lines: readonly string[]
  readonly data: Record<string, unknown> | null
}

/** The datums and every floor against them; no lines and no data on a plan that names none. */
export function datumAnswer(plan: FloorPlan, display: Display): DatumAnswer {
  const datums = planDatums(plan)
  if (datums.length === 0) return { lines: [], data: null }
  const ref = datumReference(plan)
  const inRef = (level: number | null): string | Said => (ref === null || level === null ? '' : said('datums.inReference', { level: levelWords(level, display), reference: name(ref.name) }))
  const lines = [english(said('datums.heading', { reference: ref === null ? '' : said('datums.heading.reference', { reference: name(ref.name) }) }))]
  for (const d of datums) lines.push(`  ${english(said('datums.line', { name: name(d.name), kind: datumKindSaid(d), level: levelWords(d.level, display), inReference: inRef(d.inReference) }))}`)
  const floors = floorsAgainstDatums(plan)
  const byId = new Map(datums.map((d) => [d.id, d] as const))
  if (floors.length > 0) {
    lines.push(english(said('datums.floors.heading')))
    for (const f of floors) {
      const against = joined(f.against.map((a) => againstSaid(a.above, byId.get(a.datum)!.name, display)), 'join.semicolon')
      lines.push(`  ${english(said('datums.floor', { floor: name(f.name), level: levelWords(f.level, display), inReference: inRef(f.inReference), against }))}`)
    }
  }
  const flood = floodDatum(plan)
  const below = floorsBelowFlood(plan)
  if (flood !== null) {
    if (below.length === 0) lines.push(english(said('datums.flood.clear', { datum: name(flood.name) })))
    for (const b of below) lines.push(english(said('datums.flood.below', { floor: name(b.name), by: lengthText(b.below, display), datum: name(flood.name) })))
  }
  lines.push(english(said('datums.rule')))
  const data = {
    datums: datums.map((d) => ({ id: d.id, kind: d.kind, name: d.name, level: settle(d.level), inReference: d.inReference === null ? null : settle(d.inReference) })),
    reference: ref === null ? null : { name: ref.name, zero: settle(ref.zero) },
    floors: floors.map((f) => ({ floor: f.floor, name: f.name, building: f.building, level: settle(f.level), inReference: f.inReference === null ? null : settle(f.inReference), above: Object.fromEntries(f.against.map((a) => [a.datum, settle(a.above)])) })),
    flood: flood === null ? null : flood.id,
    belowFlood: below.map((b) => ({ floor: b.floor, datum: b.datum.id, below: settle(b.below) })),
  }
  return { lines, data }
}
