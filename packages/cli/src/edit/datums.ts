/**
 * The site's named datums set (ARE-91, `grid_set_datums`): the datums the site is designed
 * against, the person's own reference, and floors and buildings' pads set against a datum.
 *
 * Levels are stored from the ground floor's finished floor, the datum of every site level (C7).
 * A datum's level is read in the person's reference when one is in force; a new zero keeps the datums where they are in that reference. A floor set against
 * a datum gets its `elevation`, except the floor at the plan's 0, which stays there: the datums
 * and the reference's zero move under it instead. A pad set against a datum is the building's
 * `pad`. Every figure is the person's own: Grid supplies none.
 */
import { floorElevations, planBuildings, planDatums, planFloors, tolerance, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said, type Value } from '@ongrid/floorplan/messages'
import type { DatumKind } from '@ongrid/floorplan/types/floorplan'
import { againstSaid, datumAnswer, datumKindSaid, levelWords } from '../quantities/datums'
import type { Survey } from '../quantities/survey'
import { displayFor, lengthText } from '../quantities/units'
import { emptyPatch, type PartList, type Patch } from './edits'
import { EditRefused } from './refused'

/** One datum as given: its kind, level and name. */
export interface DatumGiven {
  readonly kind: DatumKind
  readonly level: number
  readonly name?: string
}

/** A floor or a building's pad set against a datum: `by` metres above it (negative below). */
export interface AgainstDatum {
  readonly id: string
  readonly by: number
  readonly datum: string
}

export interface DatumsRequest {
  /** Replaces the list; empty for none. */
  readonly datums?: readonly DatumGiven[]
  /** The person's own reference, or null to take it out. */
  readonly reference?: string | null
  /** The ground floor's finished floor in the reference. */
  readonly zero?: number
  readonly floors?: readonly AgainstDatum[]
  readonly pads?: readonly AgainstDatum[]
}

interface Datum {
  id: string
  kind: DatumKind
  level: number
  name?: string
}

const ID_OF: Readonly<Record<DatumKind, string>> = { 'street-crown': 'street-crown', flood: 'flood', grade: 'grade', other: 'datum' }
/** The words a datum's kind is also asked by. */
const KIND_ALIAS: Readonly<Record<string, DatumKind>> = { crown: 'street-crown', street: 'street-crown', datum: 'other' }
const settle = (value: number): number => Number(value.toPrecision(12)) + 0
const refuse = (sentence: Said): never => {
  throw new EditRefused(english(sentence))
}
const names = (ids: readonly string[]): Value => joined(ids.map((id) => name(id)), 'join.comma', 'join.and')

/** The datums, the reference, floors and pads set as asked. */
export function setDatums(survey: Survey, request: DatumsRequest): Patch {
  const plan = survey.plan
  const display = displayFor(undefined, undefined, plan)
  if (Object.values(request).every((v) => v === undefined)) refuse(said('edit.datums.nothing'))
  const site: Record<string, unknown> = { ...(plan.site ?? {}) }
  const lines: string[] = []
  const stated = plan.site?.datumReference
  let reference: { name: string; zero: number } | null = stated === undefined ? null : { name: stated.name, zero: stated.zero }
  let datums: Datum[] = planDatums(plan).map((d) => ({ id: d.id, kind: d.kind, level: d.level, ...(d.name === d.id ? {} : { name: d.name }) }))
  const shift = (by: number): void => {
    datums = datums.map((d) => ({ ...d, level: settle(d.level + by) }))
  }

  // The reference first: a new zero keeps the datums where they are in it.
  if (request.reference === null) {
    if (reference !== null) lines.push(english(said('edit.datums.reference.removed')))
    reference = null
  } else if (request.reference !== undefined || request.zero !== undefined) {
    const refName = request.reference ?? reference?.name
    if (refName === undefined) refuse(said('edit.datums.noReference'))
    const zero = request.zero ?? reference?.zero
    if (zero === undefined) refuse(said('edit.datums.noZero', { reference: name(refName!) }))
    const before = reference
    reference = { name: refName!, zero: zero! }
    lines.push(english(said('edit.datums.reference', { reference: name(reference.name), zero: levelWords(reference.zero, display) })))
    const moved = before === null ? 0 : settle(before.zero - reference.zero)
    if (request.datums === undefined && datums.length > 0 && Math.abs(moved) > 0) {
      shift(moved)
      lines.push(english(said('edit.datums.reference.kept', { reference: name(reference.name), by: lengthText(Math.abs(moved), display) })))
    }
  }

  // The datums, replacing the list, read from the floor or in the reference.
  if (request.datums !== undefined) {
    const inReference = reference !== null
    const taken = new Set<string>()
    datums = request.datums.map((d) => {
      const base = ID_OF[d.kind]
      let id = base
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
      taken.add(id)
      return { id, kind: d.kind, level: settle(inReference ? d.level - reference!.zero : d.level), ...(d.name === undefined ? {} : { name: d.name }) }
    })
    if (datums.length > 0) lines.push(english(said(inReference ? 'edit.datums.read.reference' : 'edit.datums.read.floor', inReference ? { reference: name(reference!.name), zero: levelWords(reference!.zero, display) } : {})))
  }

  const datumOf = (asked: string): Datum => {
    const key = asked.trim().toLowerCase()
    const found = datums.find((d) => d.id.toLowerCase() === key) ?? datums.find((d) => (d.name ?? '').toLowerCase() === key) ?? datums.find((d) => d.kind === (KIND_ALIAS[key] ?? key))
    if (found === undefined) refuse(said('edit.datums.unknown', { datum: name(asked), known: datums.length === 0 ? said('edit.datums.known.none') : said('edit.datums.known', { datums: names(datums.map((d) => d.name ?? d.id)) }) }))
    return found!
  }
  const called = (d: Datum): string => d.name ?? d.id

  // Floors against a datum: the floor at the plan's 0 moves the datums under it; any other gets its elevation.
  const floors = planFloors(plan)
  const levels = floorElevations(plan).floors
  const near = tolerance('datumLevel')
  const asked = new Set<string>()
  for (const f of request.floors ?? []) {
    if (asked.has(f.id)) refuse(said('edit.datums.twice', { part: name(f.id) }))
    asked.add(f.id)
    if (!floors.some((floor) => floor.id === f.id)) refuse(said('edit.datums.unknownFloor', { floor: name(f.id), known: names(floors.map((floor) => floor.id)) }))
  }
  const isZero = (id: string): boolean => {
    const floor = floors.find((f) => f.id === id)!
    return (floor.elevation === undefined || Math.abs(floor.elevation) <= near) && Math.abs(levels.get(id)?.floorLevel ?? 0) <= near
  }
  const atZero = (request.floors ?? []).filter((f) => isZero(f.id))
  if (atZero.length > 1) refuse(said('edit.datums.zeroTwice', { floor: name(atZero[1]!.id) }))
  const floorName = (id: string): string => floors.find((f) => f.id === id)?.name || id
  for (const f of atZero) {
    const datum = datumOf(f.datum)
    const by = settle(-f.by - datum.level)
    shift(by)
    if (reference !== null) reference = { ...reference, zero: settle(reference.zero - by) }
    lines.push(english(said('edit.datums.floor', { floor: name(floorName(f.id)), where: againstSaid(f.by, called(datum), display), level: levelWords(0, display) })))
    lines.push(english(said('edit.datums.zeroFloor', { floor: name(floorName(f.id)), by: `${by < 0 ? '−' : '+'}${lengthText(Math.abs(by), display)}`, reference: reference === null ? '' : said('edit.datums.zeroFloor.reference', { reference: name(reference.name), zero: levelWords(reference.zero, display) }) })))
  }
  const floorParts = new Map<string, Readonly<Record<string, unknown>>>()
  for (const f of (request.floors ?? []).filter((f) => !isZero(f.id))) {
    const datum = datumOf(f.datum)
    const elevation = settle(datum.level + f.by)
    floorParts.set(f.id, { elevation })
    lines.push(english(said('edit.datums.floor', { floor: name(floorName(f.id)), where: againstSaid(f.by, called(datum), display), level: levelWords(elevation, display) })))
  }

  // Pads against a datum.
  let buildings = plan.buildings
  if ((request.pads ?? []).length > 0) {
    const read = planBuildings(plan)
    const padded = new Set<string>()
    for (const p of request.pads!) {
      if (padded.has(p.id)) refuse(said('edit.datums.twice', { part: name(p.id) }))
      padded.add(p.id)
      if (!read.some((b) => b.id === p.id)) refuse(said('edit.datums.unknownBuilding', { building: name(p.id), known: read.length === 0 ? said('edit.datums.buildings.none') : said('edit.datums.buildings', { buildings: names(read.map((b) => b.id)) }) }))
      const datum = datumOf(p.datum)
      const pad = settle(datum.level + p.by)
      buildings = (buildings ?? []).map((b) => (b.id === p.id ? { ...b, pad } : b))
      lines.push(english(said('edit.datums.pad', { building: name(read.find((b) => b.id === p.id)!.name), where: againstSaid(p.by, called(datum), display), level: levelWords(pad, display) })))
    }
  }

  if (datums.length === 0) delete site['datums']
  else site['datums'] = datums
  if (reference === null) delete site['datumReference']
  else site['datumReference'] = reference
  lines.unshift(english(datums.length === 0 ? said('edit.datums.none') : said('edit.datums.list', { datums: joined(datums.map((d) => said('edit.datums.item', { name: name(called(d)), kind: datumKindSaid(d), level: levelWords(d.level, display) })), 'join.semicolon') })))

  // The answer reads the plan as it will be.
  const after: FloorPlan = {
    ...plan,
    site: site as FloorPlan['site'],
    ...(buildings === undefined ? {} : { buildings }),
    ...(floorParts.size === 0 ? {} : { floors: (plan.floors ?? []).map((f) => (floorParts.has(f.id) ? { ...f, ...floorParts.get(f.id) } : f)) }),
  }
  const answer = datumAnswer(after, display)
  const parts = new Map<PartList, ReadonlyMap<string, Readonly<Record<string, unknown>>>>(floorParts.size === 0 ? [] : [['floors', floorParts]])
  return {
    ...emptyPatch([...lines, ...answer.lines]),
    plan: { site: Object.keys(site).length === 0 ? null : site, ...(buildings === plan.buildings ? {} : { buildings }) },
    ...(parts.size === 0 ? {} : { parts }),
    extra: { datums: answer.data },
  }
}
